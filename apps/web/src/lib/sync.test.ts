import {
  createScheduler,
  markedSkills,
  type ResurfaceEvent,
  type ReviewEvent,
  rateAndRecord,
  recordStudy,
  replay,
  uuidv7,
} from "@notablia/scheduler";
import { Dexie } from "dexie";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as backendModule from "./backend";
import { closeDeviceDb, DATABASE_NAME, deviceDb } from "./db";
import {
  clearAccountData,
  recordMarks,
  recordResets,
  recordReview,
  unsavedReviewCount,
  unsavedReviews,
} from "./device-data";
import * as downloads from "./downloads";
import { readMarked } from "./marks";
import {
  type AccountEvent,
  AFTER_ANSWER_MS,
  type EventsApi,
  eventsApi,
  FETCH_PAGE,
  fetchEvents,
  holdFetches,
  isLoaded,
  markLoaded,
  retrySources,
  saveBeforeSignOut,
  syncActivity,
  syncAfterAnswer,
  syncEvents,
  syncEventsNow,
  syncLine,
  UnreadableEvents,
  UPLOAD_BATCH,
  uploadEvents,
} from "./sync";

const scheduler = await createScheduler();
const SKILL = "f/a/recall";
const QUOTE = "f/q/resurface";

/** The backend's rules for events (SYNC-2, SYNC-3, SYNC-5), in memory. */
class Account implements EventsApi {
  events: AccountEvent[] = [];
  saves: string[][] = [];
  fetches: number[] = [];

  async save(events: readonly Omit<AccountEvent, "number">[]) {
    this.saves.push(events.map((event) => event.id));
    const fresh = events.filter((event) => !this.events.some((e) => e.id === event.id));
    for (const event of fresh) this.events.push({ ...event, number: this.events.length + 1 });
  }

  async fetch(after: number, limit: number) {
    this.fetches.push(after);
    return this.events.filter((event) => event.number > after).slice(0, limit);
  }

  /** An event from another device. */
  add(event: Omit<AccountEvent, "number">) {
    this.events.push({ ...event, number: this.events.length + 1 });
  }
}

/** A rating made on this device at `at`, kept as the app keeps it. */
async function rateHere(at: Date, rating: 1 | 2 | 3 | 4 = 3, skillId = SKILL) {
  const db = deviceDb();
  const { card, event } = rateAndRecord(scheduler, {
    skillId,
    revision: "sha256:a",
    card: await db.cards.get(skillId),
    rating,
    shownAt: at,
    ratedAt: at,
    utcOffset: 60,
  });
  await recordReview(event, card);
  return event;
}

/** A rating made on another device, as the account returns it. */
function ratedElsewhere(at: Date, rating = 3, skillId = SKILL): Omit<AccountEvent, "number"> {
  return {
    id: uuidv7(at),
    kind: "review",
    skill_id: skillId,
    revision: "sha256:a",
    rating,
    feedback: null,
    shown_at: at.toISOString(),
    answered_at: at.toISOString(),
    utc_offset: -300,
  };
}

const at = (minutes: number) => new Date(Date.UTC(2026, 11, 10, 8, minutes));

beforeEach(() => clearAccountData());
afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe("SCH-30, SYNC-15: syncing decisions", () => {
  it("pages past an unknown kind, passes an unusable known value, then reads the held event after an update", async () => {
    const account = new Account();
    const invalid = ratedElsewhere(at(0), 9);
    account.add(invalid);
    const laterRecognized = { ...ratedElsewhere(at(1)), rating: null, kind: "future-mark" };
    account.add(laterRecognized);
    for (let i = 2; i < FETCH_PAGE; i++) account.add(invalid);
    const review = ratedElsewhere(at(2));
    account.add(review);
    const db = deviceDb();

    await fetchEvents(account, db);
    expect(account.fetches).toEqual([0, FETCH_PAGE]);
    expect(await db.sync.get("events")).toMatchObject({ fetched: 1 });
    expect(await db.reviews.toArray()).toEqual([expect.objectContaining({ id: review.id })]);
    expect(await db.cards.get(SKILL)).toMatchObject({ reps: 1 });

    await fetchEvents(account, db);
    expect(account.fetches.slice(2)).toEqual([1, FETCH_PAGE + 1]);
    expect(await db.markEvents.count()).toBe(0);
    // The updated app recognizes the kind at the same server number.
    account.events = account.events.map((event) =>
      event.id === laterRecognized.id ? { ...event, kind: "mark" } : event,
    );
    await fetchEvents(account, db);
    expect(account.fetches.slice(4)).toEqual([1, FETCH_PAGE + 1]);
    expect(await db.sync.get("events")).toMatchObject({ fetched: FETCH_PAGE + 1 });
    expect(markedSkills(await db.markEvents.toArray())).toEqual(new Set([SKILL]));
    expect(await db.cards.get(SKILL)).toMatchObject({ reps: 1 });
  });

  it("uploads both decisions, without changing or replaying the skill's card", async () => {
    const account = new Account();
    await rateHere(at(0));
    const db = deviceDb();
    const card = await db.cards.get(SKILL);
    await recordMarks([{ skills: [SKILL], revision: "sha256:a" }], "mark", at(1));
    await recordMarks([{ skills: [SKILL], revision: "sha256:a" }], "unmark", at(2));
    expect(await unsavedReviewCount()).toBe(3);
    await uploadEvents(account, db);
    expect(account.events.map(({ kind, rating, feedback }) => [kind, rating, feedback])).toEqual([
      ["review", 3, null],
      ["mark", null, null],
      ["unmark", null, null],
    ]);
    await fetchEvents(account, db);
    expect(await unsavedReviewCount()).toBe(0);
    expect(markedSkills(await db.markEvents.toArray()).has(SKILL)).toBe(false);
    expect(await db.cards.get(SKILL)).toEqual(card);
  });
});

describe("SYNC-1: uploading", () => {
  it("uploads the events the backend hasn't confirmed, oldest first, and marks them as saved", async () => {
    const account = new Account();
    const second = await rateHere(at(2), 3, "f/b/recall");
    const first = await rateHere(at(1));
    const quote: ResurfaceEvent = {
      id: uuidv7(at(3)),
      skillId: QUOTE,
      revision: "sha256:q",
      feedback: "more",
      shownAt: at(3),
      givenAt: at(3),
      utcOffset: 60,
    };
    await deviceDb().resurfaceEvents.add({ ...quote, unsaved: 1 });
    expect(await unsavedReviewCount()).toBe(3);

    await uploadEvents(account);
    expect(account.saves).toEqual([[first.id, second.id, quote.id]]);
    expect(account.events.map((e) => [e.kind, e.rating, e.feedback])).toEqual([
      ["review", 3, null],
      ["review", 3, null],
      ["resurface", null, "more"],
    ]);
    expect(await unsavedReviewCount()).toBe(0);

    await uploadEvents(account);
    expect(account.saves).toHaveLength(1);
  });

  it(`sends at most ${UPLOAD_BATCH} events in one request`, async () => {
    const account = new Account();
    const events: ReviewEvent[] = Array.from({ length: UPLOAD_BATCH + 20 }, (_, i) => ({
      id: uuidv7(new Date(at(0).getTime() + i)),
      skillId: `f/${i}/recall`,
      revision: "sha256:a",
      rating: 3,
      shownAt: at(0),
      ratedAt: at(0),
      utcOffset: 0,
    }));
    await deviceDb().reviews.bulkAdd(events.map((event) => ({ ...event, unsaved: 1 as const })));
    await uploadEvents(account);
    expect(account.saves.map((ids) => ids.length)).toEqual([UPLOAD_BATCH, 20]);
    expect(await unsavedReviewCount()).toBe(0);
  });

  it("sends 12,500 events of one step in 25 requests, from one read of the device (SYNC-17)", async () => {
    const words = Array.from({ length: 6250 }, (_, i) => ({
      skills: [`f/w${i}/understand`, `f/w${i}/produce`],
      revision: "sha256:a",
    }));
    await recordMarks(words, "mark", at(0));
    const reads = vi.spyOn(deviceDb().markEvents, "where");
    const requests: string[][] = [];
    let later: ReviewEvent | undefined;
    const api: EventsApi = {
      fetch: async () => [],
      save: async (events) => {
        if (requests.length === 3) throw new Error("offline");
        requests.push(events.map((event) => event.id));
      },
    };
    await expect(uploadEvents(api)).rejects.toThrow("offline");
    // The rest waits, and nothing that is saved goes up again.
    expect(await unsavedReviewCount()).toBe(12_500 - 3 * UPLOAD_BATCH);

    reads.mockClear();
    api.save = async (events) => {
      later ??= await rateHere(at(1));
      requests.push(events.map((event) => event.id));
    };
    await uploadEvents(api);
    expect(requests).toHaveLength(26);
    expect(new Set(requests.flat()).size).toBe(12_501);
    expect(requests.at(-1)).toEqual([later?.id]);
    // Those set aside, what waits, what was made meanwhile, and that nothing is left.
    expect(reads).toHaveBeenCalledTimes(4);
    expect(await unsavedReviewCount()).toBe(0);
  }, 60_000);

  it("keeps an event made while a batch is on its way for the next batch", async () => {
    const account = new Account();
    await rateHere(at(1));
    let later: ReviewEvent | undefined;
    const save = account.save.bind(account);
    account.save = async (events) => {
      later ??= await rateHere(at(2));
      await save(events);
    };
    await uploadEvents(account);
    expect(account.saves[1]).toEqual([later?.id]);
    expect(await unsavedReviewCount()).toBe(0);
  });

  it("keeps the events marked when the backend can't be reached, and says so (SYNC-11)", async () => {
    const account = new Account();
    account.save = () => Promise.reject(new Error("offline"));
    await rateHere(at(1));
    await expect(syncEvents(account)).rejects.toThrow("offline");
    expect(await unsavedReviewCount()).toBe(1);
    expect(syncActivity()).toEqual({ running: false, failed: true });
    await syncEvents(new Account());
    expect(syncActivity()).toEqual({ running: false, failed: false });
  });
});

describe("SYNC-14: when saving fails", () => {
  it("remembers since when, and forgets it once the events are saved", async () => {
    const account = new Account();
    const save = vi.spyOn(account, "save").mockRejectedValue(new Error("unreachable"));
    await rateHere(at(1));
    await expect(syncEvents(account)).rejects.toThrow("unreachable");
    const [failure] = await deviceDb().failures.toArray();
    expect(failure?.what).toBe("saving");
    expect(await saveBeforeSignOut(account)).toBe(false);
    expect(await deviceDb().failures.toArray()).toEqual([failure]);
    save.mockRestore();
    await syncEvents(account);
    expect(await deviceDb().failures.count()).toBe(0);
  });

  it("reads the sources again only while that fails", async () => {
    const download = vi.spyOn(downloads, "syncSources").mockResolvedValue(0);
    await retrySources();
    expect(download).not.toHaveBeenCalled();
    await deviceDb().failures.put({ what: "sources", since: at(0) });
    await retrySources();
    expect(download).toHaveBeenCalledTimes(1);
  });

  it("isn't what a failed fetch is", async () => {
    const account = new Account();
    account.fetch = () => Promise.reject(new Error("unreachable"));
    await rateHere(at(1));
    await expect(syncEvents(account)).rejects.toThrow("unreachable");
    expect(await deviceDb().failures.count()).toBe(0);
  });
});

describe("SYNC-13: events the backend can't read", () => {
  /** An account that refuses a whole request with one of `unreadable` in it (SYNC-2). */
  class StrictAccount extends Account {
    requests = 0;
    readonly unreadable: Set<string>;
    constructor(unreadable: Set<string>) {
      super();
      this.unreadable = unreadable;
    }
    override async save(events: readonly Omit<AccountEvent, "number">[]) {
      this.requests++;
      if (events.some((event) => this.unreadable.has(event.id))) {
        throw new UnreadableEvents("an event can't be read");
      }
      await super.save(events);
    }
  }

  /** `count` ratings on this device, a millisecond apart. */
  async function rateMany(count: number): Promise<string[]> {
    const events = Array.from({ length: count }, (_, i) => ({
      id: uuidv7(new Date(at(0).getTime() + i)),
      skillId: `f/${i}/recall`,
      revision: "sha256:a",
      rating: 3 as const,
      shownAt: at(0),
      ratedAt: at(0),
      utcOffset: 0,
      unsaved: 1 as const,
    }));
    await deviceDb().reviews.bulkAdd(events);
    return events.map((event) => event.id);
  }

  const saved = (account: Account) => account.events.map((event) => event.id);

  it("finds one among 500 in at most 18 more requests, and saves all others in order", async () => {
    const ids = await rateMany(UPLOAD_BATCH);
    const bad = ids[321] ?? "";
    const account = new StrictAccount(new Set([bad]));
    await uploadEvents(account);
    expect(account.requests).toBeLessThanOrEqual(19);
    expect(saved(account)).toEqual(ids.filter((id) => id !== bad));
    expect(await unsavedReviews()).toEqual({ waiting: 0, setAside: 1 });
    // It stays on the device, and signing out would lose it (DEV-4, ACC-11).
    expect(await deviceDb().reviews.count()).toBe(UPLOAD_BATCH);
    expect(await unsavedReviewCount()).toBe(1);
    expect(await saveBeforeSignOut(account)).toBe(false);
  });

  it("finds several, the first and the last among them", async () => {
    const ids = await rateMany(7);
    const bad = new Set([ids[0], ids[3], ids[6]] as string[]);
    const account = new StrictAccount(bad);
    await uploadEvents(account);
    expect(saved(account)).toEqual(ids.filter((id) => !bad.has(id)));
    expect(await unsavedReviews()).toEqual({ waiting: 0, setAside: 3 });
  });

  it("sets an event of any kind aside, goes on to fetch, and isn't a failed sync", async () => {
    const [reset] = await recordResets([{ skills: [SKILL], revision: "sha256:new" }], at(1));
    const account = new StrictAccount(new Set([reset?.id ?? ""]));
    account.add(ratedElsewhere(at(2), 3, "f/b/recall"));
    await syncEvents(account);
    expect(await unsavedReviews()).toEqual({ waiting: 0, setAside: 1 });
    expect(await deviceDb().reviews.count()).toBe(1);
    expect(syncActivity()).toEqual({ running: false, failed: false });
  });

  it("sets nothing aside when the connection is lost, also in the middle of the search", async () => {
    const ids = await rateMany(8);
    const account = new StrictAccount(new Set([ids[7] ?? ""]));
    const save = account.save.bind(account);
    account.save = async (events) => {
      if (account.requests === 3) throw new Error("connection lost");
      await save(events);
    };
    await expect(uploadEvents(account)).rejects.toThrow("connection lost");
    // The halves that got through are saved; the rest waits.
    expect(saved(account)).toEqual(ids.slice(0, 4));
    expect(await unsavedReviews()).toEqual({ waiting: 4, setAside: 0 });
  });

  it("sends the events set aside again once at each start, and saves those it can", async () => {
    const [first, second] = await rateMany(2);
    const account = new StrictAccount(new Set([first ?? "", second ?? ""]));
    await uploadEvents(account);
    const { requests } = account;
    await uploadEvents(account);
    expect(account.requests).toBe(requests);

    // The next start, with a backend that reads one of them.
    closeDeviceDb();
    account.unreadable.delete(first ?? "");
    await uploadEvents(account);
    expect(saved(account)).toEqual([first]);
    expect(await unsavedReviews()).toEqual({ waiting: 0, setAside: 1 });
    const after = account.requests;
    await uploadEvents(account);
    expect(account.requests).toBe(after);
  });

  it("saves new answers before it tries those set aside again", async () => {
    const [bad = ""] = await rateMany(1);
    await uploadEvents(new StrictAccount(new Set([bad])));
    closeDeviceDb();
    const fresh = await rateHere(at(5));
    const account = new Account();
    const save = account.save.bind(account);
    account.save = async (events) => {
      if (events.some((event) => event.id === bad)) throw new Error("connection lost");
      await save(events);
    };
    await expect(uploadEvents(account)).rejects.toThrow("connection lost");
    expect(saved(account)).toEqual([fresh.id]);
    expect(await unsavedReviews()).toEqual({ waiting: 0, setAside: 1 });
  });

  it("tries again with the next sync when a start had no connection", async () => {
    const ids = await rateMany(1);
    await uploadEvents(new StrictAccount(new Set(ids)));
    closeDeviceDb();
    const account = new Account();
    const save = vi.spyOn(account, "save").mockRejectedValueOnce(new Error("offline"));
    await expect(uploadEvents(account)).rejects.toThrow("offline");
    expect(await unsavedReviews()).toEqual({ waiting: 0, setAside: 1 });
    await uploadEvents(account);
    expect(save).toHaveBeenCalledTimes(2);
    expect(await unsavedReviewCount()).toBe(0);
  });

  it("tells an unreadable event from any other failure by PostgreSQL's class 22", async () => {
    const rpc = vi.fn();
    vi.spyOn(backendModule, "backend").mockReturnValue({ rpc } as never);
    rpc.mockResolvedValueOnce({ error: { code: "22P02", message: "unreadable" } });
    await expect(eventsApi.save([])).rejects.toBeInstanceOf(UnreadableEvents);
    for (const error of [{ code: "42501", message: "no" }, { message: "Failed to fetch" }]) {
      rpc.mockResolvedValueOnce({ error });
      const failure = await eventsApi.save([]).catch((reason: unknown) => reason);
      expect(failure).toBeInstanceOf(Error);
      expect(failure).not.toBeInstanceOf(UnreadableEvents);
    }
  });
});

/** A device merges page by page, but computes the cards of its first load at the end (DEV-19). */
const LOADED = [
  ["on the first load", false],
  ["on a loaded device", true],
] as const;

describe.each(LOADED)("SYNC-5, SYNC-6: fetching and merging %s", (_, loaded) => {
  beforeEach(async () => {
    if (loaded) await markLoaded();
  });

  it(`fetches after the highest number seen, in pages of ${FETCH_PAGE}`, async () => {
    const account = new Account();
    for (let i = 0; i < 2 * FETCH_PAGE + 5; i++) {
      account.add(ratedElsewhere(new Date(at(0).getTime() + i), 3, `f/${i % 50}/recall`));
    }
    await fetchEvents(account);
    expect(account.fetches).toEqual([0, FETCH_PAGE, 2 * FETCH_PAGE]);
    expect(await deviceDb().reviews.count()).toBe(2 * FETCH_PAGE + 5);

    account.add(ratedElsewhere(at(30)));
    await fetchEvents(account);
    expect(account.fetches.at(-1)).toBe(2 * FETCH_PAGE + 5);
    expect(await deviceDb().reviews.count()).toBe(2 * FETCH_PAGE + 6);
  });

  it("rebuilds a card from the reviews of both devices, in the order they happened", async () => {
    const account = new Account();
    const mine = [await rateHere(at(10), 3)];
    await uploadEvents(account);
    // The other device rated the same card earlier and later, offline.
    account.add(ratedElsewhere(at(5), 1));
    account.add(ratedElsewhere(at(20), 4));
    await fetchEvents(account);

    const reviews = await deviceDb().reviews.toArray();
    expect(reviews).toHaveLength(3);
    expect(reviews.map((r) => r.ratedAt.getTime()).sort()).toEqual(
      [at(5), at(10), at(20)].map((d) => d.getTime()),
    );
    // Fetched events are saved already; this device's own wasn't added twice.
    expect(await unsavedReviewCount()).toBe(0);
    expect(mine[0] && (await deviceDb().reviews.get(mine[0].id))).toBeDefined();
    expect(await deviceDb().cards.get(SKILL)).toEqual(replay(scheduler, SKILL, reviews));
  });

  it("adds feedback on quotes and holds the number at the first kind it doesn't know (SYNC-15)", async () => {
    const account = new Account();
    account.add({
      ...ratedElsewhere(at(1)),
      kind: "resurface",
      skill_id: QUOTE,
      rating: null,
      feedback: "less",
    });
    account.add({ ...ratedElsewhere(at(2)), kind: "highlight" });
    await fetchEvents(account);
    expect(await deviceDb().resurfaceEvents.toArray()).toEqual([
      expect.objectContaining({
        skillId: QUOTE,
        feedback: "less",
        givenAt: at(1),
        utcOffset: -300,
      }),
    ]);
    expect(await deviceDb().reviews.count()).toBe(0);
    expect(account.fetches).toEqual([0]);
    await fetchEvents(account);
    expect(account.fetches).toEqual([0, 1]);
  });

  it("gives both devices the same card, whatever order the events reached each one", async () => {
    const account = new Account();
    const events = [at(1), at(2), at(3), at(4)].map((time, i) => ratedElsewhere(time, (i % 4) + 1));
    for (const event of [events[2], events[0], events[3], events[1]]) {
      if (event) account.add(event);
    }
    await fetchEvents(account);
    const card = await deviceDb().cards.get(SKILL);

    await clearAccountData();
    if (loaded) await markLoaded();
    const inOrder = new Account();
    for (const event of events) inOrder.add(event);
    await fetchEvents(inOrder);
    expect(await deviceDb().cards.get(SKILL)).toEqual(card);
  });
});

describe("DEV-19: the first load of a device", () => {
  /** Three pages of ratings of 40 skills, some started over in between. */
  function longAccount(): Account {
    const account = new Account();
    for (let i = 0; i < 2 * FETCH_PAGE + 300; i++) {
      const event = ratedElsewhere(new Date(at(0).getTime() + i * 1000), (i % 4) + 1);
      event.skill_id = `f/${i % 40}/recall`;
      account.add(i % 97 === 0 ? { ...event, kind: "reset", rating: null } : event);
    }
    // The last event of a skill can be its reset: the skill is new again.
    account.add({ ...ratedElsewhere(at(59)), kind: "reset", rating: null, skill_id: "f/7/recall" });
    return account;
  }

  /** Every card, rebuilt one by one from the whole log. */
  async function expectedCards() {
    const db = deviceDb();
    const [reviews, resets] = [await db.reviews.toArray(), await db.resetEvents.toArray()];
    const skills = [...new Set(reviews.map((event) => event.skillId))].sort();
    return skills.flatMap((skillId) => replay(scheduler, skillId, reviews, resets) ?? []);
  }

  it("computes the cards once, after the last page, from the whole log", async () => {
    const account = longAccount();
    const cardsAt: number[] = [];
    const fetch = account.fetch.bind(account);
    account.fetch = async (after, limit) => {
      cardsAt.push(await deviceDb().cards.count());
      return fetch(after, limit);
    };
    await fetchEvents(account);
    expect(cardsAt).toEqual([0, 0, 0]);
    const cards = await deviceDb().cards.orderBy(":id").toArray();
    expect(cards).toHaveLength(39);
    expect(cards).toEqual(await expectedCards());
    // They aren't computed again without new events.
    const clear = vi.spyOn(deviceDb().cards, "clear");
    await fetchEvents(account);
    expect(clear).not.toHaveBeenCalled();
  });

  it.each([1, 2, 3])(
    "goes on after an interruption at page %i, with the same cards",
    async (stop) => {
      const account = longAccount();
      const fetch = account.fetch.bind(account);
      let page = 0;
      account.fetch = async (after, limit) => {
        if (++page === stop) throw new Error("connection lost");
        return fetch(after, limit);
      };
      await expect(fetchEvents(account)).rejects.toThrow("connection lost");
      expect(await deviceDb().cards.count()).toBe(0);
      closeDeviceDb();
      await fetchEvents(account);
      expect(account.fetches).toEqual([0, FETCH_PAGE, 2 * FETCH_PAGE]);
      expect(await deviceDb().cards.orderBy(":id").toArray()).toEqual(await expectedCards());
    },
  );

  it("computes them at the next start when the app closed after the last page", async () => {
    const account = new Account();
    for (let i = 0; i < FETCH_PAGE; i++) {
      account.add(ratedElsewhere(new Date(at(0).getTime() + i * 1000), 3, `f/${i % 40}/recall`));
    }
    const fetch = account.fetch.bind(account);
    account.fetch = async (after, limit) => {
      if (after > 0) throw new Error("app closed");
      return fetch(after, limit);
    };
    await expect(fetchEvents(account)).rejects.toThrow("app closed");
    account.fetch = fetch;
    closeDeviceDb();
    await fetchEvents(account);
    expect(await deviceDb().cards.orderBy(":id").toArray()).toEqual(await expectedCards());
  });

  it("rebuilds only the cards of new events once the device is loaded", async () => {
    const account = longAccount();
    await fetchEvents(account);
    await markLoaded();
    const clear = vi.spyOn(deviceDb().cards, "clear");
    account.add(ratedElsewhere(new Date(at(59).getTime() + 1000), 4, "f/7/recall"));
    await fetchEvents(account);
    expect(clear).not.toHaveBeenCalled();
    expect(await deviceDb().cards.count()).toBe(40);
    expect(await deviceDb().cards.orderBy(":id").toArray()).toEqual(await expectedCards());
  });
});

describe("SYNC-7: sessions", () => {
  it("uploads but doesn't fetch while a session runs, and syncs when it ends", async () => {
    const account = new Account();
    account.add(ratedElsewhere(at(1)));
    await rateHere(at(2), 3, "f/b/recall");
    const save = vi.spyOn(eventsApi, "save").mockImplementation((e) => account.save(e));
    const fetch = vi.spyOn(eventsApi, "fetch").mockImplementation((a, l) => account.fetch(a, l));

    const end = holdFetches();
    await syncEvents();
    expect(save).toHaveBeenCalledTimes(1);
    expect(fetch).not.toHaveBeenCalled();
    expect(await deviceDb().reviews.count()).toBe(1);

    end();
    end();
    await vi.waitFor(() => expect(fetch).toHaveBeenCalled());
    await vi.waitFor(async () => expect(await deviceDb().reviews.count()).toBe(2));
  });

  it("holds fetches until the last of two overlapping sessions ends", async () => {
    const fetch = vi.spyOn(eventsApi, "fetch").mockResolvedValue([]);
    vi.spyOn(eventsApi, "save").mockResolvedValue();
    const first = holdFetches();
    const second = holdFetches();
    first();
    await syncEvents();
    expect(fetch).not.toHaveBeenCalled();
    second();
    await vi.waitFor(() => expect(fetch).toHaveBeenCalled());
  });
});

describe("SYNC-8: when", () => {
  it("syncs once, a few seconds after a run of answers", async () => {
    vi.useFakeTimers();
    const fetch = vi.spyOn(eventsApi, "fetch").mockResolvedValue([]);
    vi.spyOn(eventsApi, "save").mockResolvedValue();
    syncAfterAnswer();
    await vi.advanceTimersByTimeAsync(AFTER_ANSWER_MS - 100);
    syncAfterAnswer();
    await vi.advanceTimersByTimeAsync(AFTER_ANSWER_MS - 100);
    expect(fetch).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(200);
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("tries nothing offline", async () => {
    vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
    const save = vi.spyOn(eventsApi, "save");
    const fetch = vi.spyOn(eventsApi, "fetch");
    await rateHere(at(1));
    await syncEventsNow();
    expect(save).not.toHaveBeenCalled();
    expect(fetch).not.toHaveBeenCalled();
  });

  it("runs one sync at a time; one asked for meanwhile follows it", async () => {
    let release: () => void = () => {};
    let running = 0;
    let most = 0;
    vi.spyOn(eventsApi, "save").mockResolvedValue();
    const fetch = vi.spyOn(eventsApi, "fetch").mockImplementation(async () => {
      running++;
      most = Math.max(most, running);
      await new Promise<void>((resolve) => {
        release = resolve;
      });
      running--;
      return [];
    });
    const first = syncEventsNow();
    await vi.waitFor(() => expect(fetch).toHaveBeenCalledTimes(1));
    const second = syncEventsNow();
    const third = syncEventsNow();
    release();
    await vi.waitFor(() => expect(fetch).toHaveBeenCalledTimes(2));
    release();
    await Promise.all([first, second, third]);
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(most).toBe(1);
  });
});

describe("SYNC-9: loaded", () => {
  it("is false on a new device, and kept once marked", async () => {
    expect(await isLoaded()).toBe(false);
    await markLoaded();
    expect(await isLoaded()).toBe(true);
    await fetchEvents(new Account());
    expect(await isLoaded()).toBe(true);
  });
});

describe("DEV-4: upgrading a database from version 5", () => {
  it("marks the events from before as not saved", async () => {
    closeDeviceDb();
    const v5 = new Dexie(DATABASE_NAME);
    v5.version(5).stores({
      sources: "feedId, addedAt",
      items: "[feedId+itemId], feedId",
      reviews: "id, skillId, ratedAt",
      cards: "cardId",
      settings: "name",
      resurfaceEvents: "id, skillId, givenAt",
      searchHistory: "[feedId+itemId], openedAt",
    });
    await v5.table("reviews").put({ id: "r1", skillId: SKILL, ratedAt: at(1) });
    await v5.table("resurfaceEvents").put({ id: "q1", skillId: QUOTE, givenAt: at(2) });
    v5.close();
    expect(await unsavedReviewCount()).toBe(2);
    expect(await isLoaded()).toBe(false);
  });
});

describe("ACC-11: saving before signing out", () => {
  it("uploads what isn't saved, and says whether all of it is", async () => {
    const account = new Account();
    await rateHere(at(1));
    expect(await saveBeforeSignOut(account)).toBe(true);
    expect(account.events).toHaveLength(1);
    expect(await unsavedReviewCount()).toBe(0);
  });

  it("says no when the upload fails, and keeps the events", async () => {
    const account = new Account();
    account.save = () => Promise.reject(new Error("unreachable"));
    await rateHere(at(1));
    expect(await saveBeforeSignOut(account)).toBe(false);
    expect(await unsavedReviewCount()).toBe(1);
  });

  it("tries nothing offline", async () => {
    vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
    const account = new Account();
    await rateHere(at(1));
    expect(await saveBeforeSignOut(account)).toBe(false);
    expect(account.saves).toEqual([]);
  });
});

describe("SYNC-11: which status line", () => {
  const idle = { running: false, failed: false };
  it("is saved once nothing is unsaved, even offline or after a failure", () => {
    expect(syncLine({ waiting: 0, setAside: 0 }, false, { running: false, failed: true })).toEqual({
      kind: "saved",
    });
  });

  it("is offline without a connection", () => {
    expect(syncLine({ waiting: 12, setAside: 0 }, false, idle)).toEqual({
      kind: "offline",
      count: 12,
    });
  });

  it("is failed after a failed sync, until the next one runs", () => {
    expect(syncLine({ waiting: 12, setAside: 0 }, true, { running: false, failed: true })).toEqual({
      kind: "failed",
      count: 12,
    });
    expect(syncLine({ waiting: 12, setAside: 0 }, true, { running: true, failed: true })).toEqual({
      kind: "saving",
      count: 12,
    });
  });

  it("is saving while reviews wait for the next sync", () => {
    expect(syncLine({ waiting: 3, setAside: 0 }, true, idle)).toEqual({ kind: "saving", count: 3 });
  });

  it("names the reviews set aside only once no other waits, online or not (SYNC-13)", () => {
    const failed = { running: false, failed: true };
    expect(syncLine({ waiting: 3, setAside: 2 }, true, failed)).toEqual({
      kind: "failed",
      count: 3,
    });
    for (const online of [true, false]) {
      expect(syncLine({ waiting: 0, setAside: 2 }, online, idle)).toEqual({
        kind: "setAside",
        count: 2,
      });
    }
  });
});

describe.each(LOADED)("UPD-11: resets of skills %s", (_, loaded) => {
  beforeEach(async () => {
    if (loaded) await markLoaded();
  });

  it("uploads a reset like the other events, in the order the events were made", async () => {
    const account = new Account();
    const rating = await rateHere(at(1));
    const [reset] = await recordResets([{ skills: [SKILL], revision: "sha256:new" }], at(2));
    await uploadEvents(account);
    expect(account.events.map((event) => [event.id, event.kind])).toEqual([
      [rating.id, "review"],
      [reset?.id, "reset"],
    ]);
    expect(account.events[1]).toMatchObject({
      skill_id: SKILL,
      revision: "sha256:new",
      rating: null,
      feedback: null,
      shown_at: at(2).toISOString(),
      answered_at: at(2).toISOString(),
    });
    expect(await unsavedReviewCount()).toBe(0);
  });

  it("counts an unsaved reset as an unsaved review (DEV-4)", async () => {
    await recordResets([{ skills: [SKILL], revision: "sha256:new" }], at(1));
    expect(await unsavedReviewCount()).toBe(1);
  });

  it("makes a skill new again when a reset arrives from another device", async () => {
    const account = new Account();
    await rateHere(at(1));
    expect(await deviceDb().cards.get(SKILL)).toBeDefined();
    account.add({
      ...ratedElsewhere(at(2)),
      kind: "reset",
      rating: null,
      revision: "sha256:new",
    });
    await fetchEvents(account);
    expect(await deviceDb().resetEvents.toArray()).toEqual([
      expect.objectContaining({ skillId: SKILL, revision: "sha256:new", resetAt: at(2) }),
    ]);
    expect(await deviceDb().cards.get(SKILL)).toBeUndefined();
  });

  it("rebuilds a card from the ratings after the last reset, wherever they were made", async () => {
    const account = new Account();
    await rateHere(at(1), 1);
    await recordResets([{ skills: [SKILL], revision: "sha256:new" }], at(2));
    account.add(ratedElsewhere(at(3), 4));
    await fetchEvents(account);
    const after = (await deviceDb().reviews.toArray()).filter((event) => event.ratedAt > at(2));
    expect(await deviceDb().cards.get(SKILL)).toEqual(replay(scheduler, SKILL, after));
  });
});

describe("SCH-30, SCH-32, SYNC-6: one device marks a word, the other starts over with it", () => {
  const skills = ["f/w/understand", "f/w/produce"];
  const item = { skills, revision: "sha256:a" };
  const elsewhere = (kind: string, when: Date) =>
    skills.map((skill) => ({ ...ratedElsewhere(when, 3, skill), kind, rating: null }));
  const state = async () => ({
    cards: await deviceDb().cards.toArray(),
    marked: [...(await readMarked(deviceDb()))].sort(),
  });

  /** What both devices end up with, each offline until its own action is done. */
  async function bothDevices(markedAt: Date, startedOverAt: Date) {
    const ends = [];
    for (const own of ["mark", "reset"]) {
      await clearAccountData();
      await markLoaded();
      const account = new Account();
      for (const skill of skills) account.add(ratedElsewhere(at(0), 3, skill));
      await fetchEvents(account);
      expect(await deviceDb().cards.count()).toBe(2);
      if (own === "mark") await recordMarks([item], "mark", markedAt);
      else await recordResets([item], startedOverAt);
      const [kind, when] = own === "mark" ? ["reset", startedOverAt] : ["mark", markedAt];
      for (const event of elsewhere(kind as string, when as Date)) account.add(event);
      await syncEvents(account);
      ends.push(await state());
    }
    return ends;
  }

  it.each([
    ["marked first", 1, 2],
    ["started over first", 2, 1],
  ])("%s: both have the mark, and no schedule under it", async (_, marked, startedOver) => {
    const ends = await bothDevices(at(marked), at(startedOver));
    expect(ends[0]).toEqual({
      cards: [],
      marked: [...skills].sort(),
    });
    expect(ends[1]).toEqual(ends[0]);
  });

  it("drops a card without reading its history when the reset came after its last rating", async () => {
    await markLoaded();
    await rateHere(at(1), 3, skills[0]);
    const history = vi.spyOn(deviceDb().reviews, "where");
    const account = new Account();
    for (const event of elsewhere("reset", at(2))) account.add(event);
    await fetchEvents(account);
    expect(await deviceDb().cards.count()).toBe(0);
    expect(history).not.toHaveBeenCalled();
  });
});

describe("CRS-9: finished lessons", () => {
  const LESSON = "f/lessons/one/study";
  const finishedHere = async (minutes: number) => {
    const event = recordStudy({
      skillId: LESSON,
      revision: "sha256:l",
      studiedAt: at(minutes),
      utcOffset: 60,
    });
    await deviceDb().studyEvents.add({ ...event, unsaved: 1 });
    return event;
  };

  it("uploads a study event like the other events, without a rating or feedback", async () => {
    const account = new Account();
    const rating = await rateHere(at(1));
    const study = await finishedHere(2);
    await uploadEvents(account);
    expect(account.events.map((event) => [event.id, event.kind])).toEqual([
      [rating.id, "review"],
      [study.id, "study"],
    ]);
    expect(account.events[1]).toMatchObject({
      skill_id: LESSON,
      revision: "sha256:l",
      rating: null,
      feedback: null,
      shown_at: at(2).toISOString(),
      answered_at: at(2).toISOString(),
      utc_offset: 60,
    });
    expect(await deviceDb().studyEvents.where("unsaved").equals(1).count()).toBe(0);
  });

  it("counts an unsaved study event as an unsaved review (DEV-4)", async () => {
    await finishedHere(1);
    expect(await unsavedReviewCount()).toBe(1);
  });

  it("adds a lesson finished on another device, once, and makes no card for it", async () => {
    const account = new Account();
    const elsewhere = {
      ...ratedElsewhere(at(3)),
      kind: "study",
      skill_id: LESSON,
      revision: "sha256:l",
      rating: null,
    };
    account.add(elsewhere);
    const own = await finishedHere(4);
    await uploadEvents(account);
    await fetchEvents(account);
    expect(await deviceDb().studyEvents.toArray()).toEqual([
      {
        id: elsewhere.id,
        skillId: LESSON,
        revision: "sha256:l",
        studiedAt: at(3),
        utcOffset: -300,
      },
      { ...own },
    ]);
    expect(await deviceDb().cards.count()).toBe(0);
  });
});
