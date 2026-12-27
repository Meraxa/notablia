import { createScheduler, NEW_ITEMS_PER_DAY, RATINGS, type Rating } from "@notablia/scheduler";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { deviceDb, recallSkill, resurfaceSkill, SOURCE_DEFAULTS } from "./db";
import { clearAccountData } from "./device-data";
import {
  giveFeedback,
  isRight,
  type Learning,
  openSession,
  rateShown,
  ratingFor,
  type Shown,
  showNext,
} from "./session";
import { changeSetting } from "./settings";

/** What a shown card says first: a concept's term, a word or a quote's text. */
const titleOf = (shown: Shown | null | undefined) => {
  if (shown?.item.kind === "quote") return shown.item.text;
  return shown?.item.kind === "vocab" ? shown.item.word.word : shown?.item.headline;
};

const TZ = "Europe/Berlin";
const ACCOUNT = "account-1";
const start = new Date("2026-12-06T10:00:00Z");
const scheduler = await createScheduler();
const minutes = (from: Date, count: number) => new Date(from.getTime() + count * 60_000);

async function addSource(feedId: string, title: string, items: number, addedAt: Date) {
  await deviceDb().sources.put({
    feedId,
    url: `https://example.com/${feedId}.json`,
    versionId: `${feedId}-v1`,
    title,
    author: null,
    homepage: null,
    description: null,
    license: null,
    credits: null,
    itemCount: items,
    origin: null,
    addedAt,
    ...SOURCE_DEFAULTS,
  });
  await deviceDb().items.bulkPut(
    Array.from({ length: items }, (_, position) => ({
      feedId,
      itemId: `i${position}`,
      position,
      revision: `sha256:${feedId}${position}`,
      kind: "concept",
      policy: "memorize",
      content: { term: `${title} ${position}`, body: `Body ${position}` },
      url: `https://example.com/${position}`,
    })),
  );
}

/** Quotes for a source: `count` of them, after its concepts. */
async function addQuotes(feedId: string, count: number, from = 100) {
  await deviceDb().items.bulkPut(
    Array.from({ length: count }, (_, i) => ({
      feedId,
      itemId: `q${i}`,
      position: from + i,
      revision: `sha256:${feedId}q${i}`,
      kind: "quote",
      policy: "resurface",
      content: {
        text: `Quote ${i}`,
        work: { type: "book", title: "A book", author: "An author" },
        note: "A note",
      },
      url: null,
    })),
  );
}

/**
 * Rates every card shown with `rating` and answers every quote with Fine, a
 * minute apart, until the session is done.
 */
async function rateAll(learning: Learning, rating: Rating, from: Date) {
  let at = from;
  const terms: string[] = [];
  for (let shown = showNext(learning, at); shown; shown = showNext(learning, at)) {
    terms.push(titleOf(shown) ?? "");
    const times = { shownAt: at, ratedAt: minutes(at, 1), givenAt: minutes(at, 1) };
    learning =
      shown.item.kind === "quote"
        ? await giveFeedback(learning, shown, "fine", times)
        : await rateShown(learning, shown, rating, times);
    at = minutes(at, 1);
    if (terms.length > 100) throw new Error("the session doesn't end");
  }
  return { learning, terms, at };
}

beforeEach(() => clearAccountData());

describe("SCH-9: a session's cards", () => {
  it("starts with today's new items: the sources in turn, each in feed order, at most 10 (SCH-6)", async () => {
    await addSource("b", "Second", 8, new Date("2026-12-02T00:00:00Z"));
    await addSource("a", "First", 3, new Date("2026-12-01T00:00:00Z"));
    const learning = await openSession(scheduler, start, TZ, ACCOUNT);
    expect(learning.session.newItems).toHaveLength(NEW_ITEMS_PER_DAY);
    expect(learning.session.newItems.slice(0, 4)).toEqual([
      recallSkill("a", "i0"),
      recallSkill("b", "i0"),
      recallSkill("a", "i1"),
      recallSkill("b", "i1"),
    ]);
    expect(showNext(learning, start)?.item).toEqual({
      kind: "note",
      skillId: recallSkill("a", "i0"),
      revision: "sha256:a0",
      source: "First",
      headline: "First 0",
      content: { kind: "concept", body: "Body 0", image: null, accept: [] },
      url: "https://example.com/0",
    });
  });

  it("leaves out the new items already introduced today (SCH-7)", async () => {
    await addSource("a", "First", 12, start);
    const first = await openSession(scheduler, start, TZ, ACCOUNT);
    const shown = showNext(first, start);
    if (!shown) throw new Error("no card");
    await rateShown(first, shown, RATINGS.easy, { shownAt: start, ratedAt: start });
    const again = await openSession(scheduler, minutes(start, 5), TZ, ACCOUNT);
    expect(again.session.newItems).toHaveLength(NEW_ITEMS_PER_DAY - 1);
    expect(again.session.newItems[0]).toBe(recallSkill("a", "i1"));
  });

  it("keeps the items it started with when a download replaces them (DEV-7)", async () => {
    await addSource("a", "First", 2, start);
    const learning = await openSession(scheduler, start, TZ, ACCOUNT);
    await deviceDb().items.put({
      feedId: "a",
      itemId: "i0",
      position: 0,
      revision: "sha256:new",
      kind: "concept",
      policy: "memorize",
      content: { term: "Changed", body: "Changed" },
      url: null,
    });
    expect(titleOf(showNext(learning, start))).toBe("First 0");
  });

  it("skips cards whose item is no longer on the device", async () => {
    await addSource("a", "First", 1, start);
    const first = await openSession(scheduler, start, TZ, ACCOUNT);
    const shown = showNext(first, start);
    if (!shown) throw new Error("no card");
    await rateShown(first, shown, RATINGS.again, { shownAt: start, ratedAt: start });
    await deviceDb().items.clear();
    const later = await openSession(scheduler, minutes(start, 5), TZ, ACCOUNT);
    expect(showNext(later, minutes(start, 5))).toBeNull();
  });
});

describe("EX-2, EX-4: how an item from notes is practised", () => {
  it("comes as a flip card first, then in what fits it", async () => {
    await addSource("a", "Notes", 0, start);
    const contents: [id: string, kind: string, content: Record<string, unknown>][] = [
      ["command", "command", { task: "Undo", command: "git reset" }],
      ["long", "concept", { term: "Four words are many", body: "An explanation of some length." }],
      ["empty", "concept", { term: "Wave", body: "*Wave*, a print" }],
      ["list", "list", { title: "Steps", entries: [{ text: "One" }, { text: "Two" }] }],
      [
        "comparison",
        "comparison",
        { title: "Which?", sides: ["A", "B"], statements: [{ text: "First", side: "A" }] },
      ],
      ...["c1", "c2", "c3", "c4", "c5"].map((id): [string, string, Record<string, unknown>] => [
        id,
        "concept",
        { term: `Term ${id}`, body: "An explanation of some length." },
      ]),
    ];
    await deviceDb().items.bulkPut(
      contents.map(([itemId, kind, content], position) => ({
        feedId: "a",
        itemId,
        position,
        revision: `sha256:${itemId}`,
        kind,
        policy: "memorize",
        content,
        url: null,
      })),
    );
    let learning = await openSession(scheduler, start, TZ, ACCOUNT);
    const seen: Record<string, string[]> = {};
    let at = start;
    for (let shown = showNext(learning, at); shown; shown = showNext(learning, at)) {
      const id = shown.item.skillId.split("/")[1] ?? "";
      seen[id] = [...(seen[id] ?? []), "exercise" in shown ? shown.exercise : "none"];
      learning = await rateShown(learning, shown, 3, { shownAt: at, ratedAt: minutes(at, 1) });
      at = minutes(at, 1);
    }
    expect(Object.values(seen).map(([first]) => first)).toEqual(contents.map(() => "flip"));
    expect(seen).toMatchObject({
      command: ["flip", "type"],
      long: ["flip", "flip"],
      empty: ["flip", "flip"],
      list: ["flip", "flip"],
    });
    // Drawn, and so the same on every device: some of the five are asked by name.
    const drawn = ["c1", "c2", "c3", "c4", "c5"].map((id) => seen[id]?.[1]);
    expect(new Set(drawn)).toEqual(new Set(["flip", "type"]));
  });

  it("fits a list by what its entries have, and asks for its parts in turn (EX-9)", async () => {
    await addSource("a", "Notes", 0, start);
    const entries = (count: number, detailed: boolean) =>
      Array.from({ length: count }, (_, i) => ({
        text: `Entry ${i}`,
        ...(detailed && i > 0 ? { detail: `Detail ${i}` } : {}),
      }));
    const rows = {
      ordered: { title: "Ordered", ordered: true, entries: entries(10, false) },
      // One entry has no detail, so none is asked for.
      half: { title: "Half", entries: entries(4, true) },
      detailed: { title: "Detailed", entries: entries(4, true).slice(1) },
      both: { title: "Both", ordered: true, entries: entries(4, true).slice(1) },
    };
    await deviceDb().items.bulkPut(
      Object.entries(rows).map(([itemId, content], position) => ({
        feedId: "a",
        itemId,
        position,
        revision: `sha256:${itemId}`,
        kind: "list",
        policy: "memorize",
        content,
        url: null,
      })),
    );
    let learning = await openSession(scheduler, start, TZ, ACCOUNT);
    const seen: Record<string, Set<string>> = {};
    const parts: number[] = [];
    let at = start;
    for (let count = 0; count < 90; count++) {
      // Again brings each back in a minute, after the others.
      const shown = showNext(learning, at);
      if (!shown || !("exercise" in shown)) break;
      const id = shown.item.skillId.split("/")[1] ?? "";
      seen[id] = (seen[id] ?? new Set()).add(shown.exercise);
      // The same on another device, and after the app was closed (EX-2).
      const again = await openSession(scheduler, at, TZ, ACCOUNT);
      const same = showNext({ ...learning, cards: again.cards }, at);
      expect(same).toMatchObject({ asked: shown.asked, exercise: shown.exercise });
      if (id === "ordered" && shown.asked) parts.push(shown.asked.part.part);
      learning = await rateShown(learning, shown, 1, { shownAt: at, ratedAt: at });
      at = minutes(at, 1 / 4);
    }
    expect(seen).toEqual({
      ordered: new Set(["flip", "order"]),
      half: new Set(["flip"]),
      detailed: new Set(["flip", "match"]),
      both: new Set(["flip", "order", "match"]),
    });
    expect(parts.length).toBeGreaterThanOrEqual(3);
    expect(parts).toEqual(parts.map((_, turn) => (turn % 2) + 1));
  });

  it("rates by mistakes: none Good, one Hard, more Again (EX-12)", () => {
    expect([0, 1, 2, 5].map(ratingFor)).toEqual([3, 2, 1, 1]);
  });

  it("counts a typed answer as right with any name or command the item accepts", () => {
    const base = { skillId: "s", revision: "r", source: "Notes", url: null, kind: "note" as const };
    const named = {
      ...base,
      headline: "Cross-site scripting",
      content: { kind: "concept" as const, body: "", image: null, accept: ["XSS"] },
    };
    expect(["cross site scripting", "xss", "csrf"].map((typed) => isRight(named, typed))).toEqual([
      true,
      true,
      false,
    ]);
    const command = {
      ...base,
      headline: "New branch",
      content: {
        kind: "command" as const,
        command: "git switch -c <name>",
        accept: ["git checkout -b <name>"],
        note: null,
      },
    };
    expect(
      ["git switch -c x", "git checkout -b x", "New branch"].map((typed) =>
        isRight(command, typed),
      ),
    ).toEqual([true, true, false]);
  });
});

describe("SCH-2: the rating buttons' intervals", () => {
  it("shows a new card's learning steps", async () => {
    await addSource("a", "First", 1, start);
    const intervals = showNext(await openSession(scheduler, start, TZ, ACCOUNT), start)?.intervals;
    expect(intervals?.[RATINGS.again]).toEqual({ amount: 1, unit: "min" });
    expect(intervals?.[RATINGS.hard]).toEqual({ amount: 6, unit: "min" });
    expect(intervals?.[RATINGS.good]).toEqual({ amount: 10, unit: "min" });
    // FSRS-7's default first stability for Easy: about 50 days.
    expect(intervals?.[RATINGS.easy]).toEqual({ amount: 2, unit: "mo" });
  });
});

describe("SCH-15: rating keeps a review event and the card", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("stores the event with its ID, skill, revision, rating, times and UTC offset (DEV-13), and the card's new state", async () => {
    // A device in Berlin in winter: one hour ahead of UTC.
    vi.spyOn(Date.prototype, "getTimezoneOffset").mockReturnValue(-60);
    await addSource("a", "First", 1, start);
    const learning = await openSession(scheduler, start, TZ, ACCOUNT);
    const shown = showNext(learning, start);
    if (!shown) throw new Error("no card");
    const ratedAt = minutes(start, 1);
    const after = await rateShown(learning, shown, RATINGS.good, { shownAt: start, ratedAt });

    const [event] = await deviceDb().reviews.toArray();
    expect(event).toEqual({
      id: expect.stringMatching(
        /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
      ),
      skillId: recallSkill("a", "i0"),
      revision: "sha256:a0",
      rating: RATINGS.good,
      shownAt: start,
      ratedAt,
      utcOffset: 60,
      // Not saved to the account until the backend confirms it (SYNC-1).
      unsaved: 1,
    });
    const card = await deviceDb().cards.get(recallSkill("a", "i0"));
    expect(card?.dueAt).toEqual(minutes(ratedAt, 10));
    expect(after.session.shown).toBe(1);
  });
});

describe("a whole first session", () => {
  it("brings each new card back until it is remembered twice in a row, then ends (SCH-10, SCH-11)", async () => {
    await addSource("a", "First", 3, start);
    const { learning, terms } = await rateAll(
      await openSession(scheduler, start, TZ, ACCOUNT),
      RATINGS.good,
      start,
    );
    expect(terms.slice(0, 3)).toEqual(["First 0", "First 1", "First 2"]);
    // Good on a new card: 10 min, then to review. Each card comes back once.
    expect(terms.filter((term) => term === "First 0")).toHaveLength(2);
    expect(terms).toHaveLength(6);
    expect(learning.session.shown).toBe(6);
    const cards = await deviceDb().cards.toArray();
    expect(cards.every((card) => card.scheduleStatus === "review")).toBe(true);
  });

  it("ends at once with Easy", async () => {
    await addSource("a", "First", 2, start);
    const { terms } = await rateAll(
      await openSession(scheduler, start, TZ, ACCOUNT),
      RATINGS.easy,
      start,
    );
    expect(terms).toEqual(["First 0", "First 1"]);
  });
});

describe("KIND-5: items this app doesn't learn", () => {
  it("leaves them out of the session, but keeps them on the device", async () => {
    await addSource("a", "First", 1, start);
    await deviceDb().items.bulkPut([
      {
        feedId: "a",
        itemId: "video",
        position: 1,
        revision: "sha256:v",
        kind: "video",
        policy: "memorize",
        content: { title: "A film" },
        url: null,
      },
      {
        feedId: "a",
        itemId: "resurfaced-concept",
        position: 2,
        revision: "sha256:c",
        kind: "concept",
        policy: "resurface",
        content: { term: "Term", body: "Body" },
        url: null,
      },
    ]);
    const learning = await openSession(scheduler, start, TZ, ACCOUNT);
    expect(learning.session.newItems).toEqual([recallSkill("a", "i0")]);
    expect([...learning.items.keys()]).toEqual([recallSkill("a", "i0")]);
    expect(await deviceDb().items.count()).toBe(3);
  });
});

describe("KIND-8: reference items and policy changes", () => {
  it("never shows a reference item, new or with a card, and shows the card again once it is memorized again", async () => {
    await addSource("a", "First", 2, start);
    await deviceDb().items.update(["a", "i1"], { policy: "reference" });
    const first = await openSession(scheduler, start, TZ, ACCOUNT);
    expect(first.session.newItems).toEqual([recallSkill("a", "i0")]);
    const shown = showNext(first, start);
    if (!shown) throw new Error("no card");
    await rateShown(first, shown, RATINGS.again, { shownAt: start, ratedAt: start });

    const later = minutes(start, 5);
    await deviceDb().items.update(["a", "i0"], { policy: "reference" });
    const asReference = await openSession(scheduler, later, TZ, ACCOUNT);
    expect(showNext(asReference, later)).toBeNull();
    expect(await deviceDb().cards.get(recallSkill("a", "i0"))).toBeDefined();

    await deviceDb().items.update(["a", "i0"], { policy: "memorize" });
    const again = await openSession(scheduler, later, TZ, ACCOUNT);
    expect(showNext(again, later)?.pick.skillId).toBe(recallSkill("a", "i0"));
  });
});

describe("SCH-9, SCH-10: quotes in a session", () => {
  it("mixes today's quotes in after every four cards", async () => {
    await addSource("a", "First", 8, start);
    await addQuotes("a", 5);
    const learning = await openSession(scheduler, start, TZ, ACCOUNT);
    expect(learning.session.quotes).toHaveLength(3);
    const { terms } = await rateAll(learning, RATINGS.easy, start);
    expect(terms.map((term) => (term.startsWith("Quote") ? "quote" : "card"))).toEqual([
      "card",
      "card",
      "card",
      "card",
      "quote",
      "card",
      "card",
      "card",
      "card",
      "quote",
      "quote",
    ]);
  });

  it("shows a quote with its work and note, and no intervals", async () => {
    await addSource("a", "First", 0, start);
    await addQuotes("a", 1);
    const shown = showNext(await openSession(scheduler, start, TZ, ACCOUNT), start);
    expect(shown).toMatchObject({
      intervals: null,
      item: {
        kind: "quote",
        skillId: resurfaceSkill("a", "q0"),
        source: "First",
        text: "Quote 0",
        work: { type: "book", title: "A book", author: "An author" },
        note: "A note",
      },
    });
  });

  it("aren't new items (SCH-7)", async () => {
    await addSource("a", "First", 0, start);
    await addQuotes("a", 12);
    const learning = await openSession(scheduler, start, TZ, ACCOUNT);
    expect(learning.session.newItems).toEqual([]);
  });
});

describe("RES-6, RES-7: feedback on a quote", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("keeps a resurface event, and the quote is done for today", async () => {
    vi.spyOn(Date.prototype, "getTimezoneOffset").mockReturnValue(-60);
    await addSource("a", "First", 0, start);
    await addQuotes("a", 1);
    const learning = await openSession(scheduler, start, TZ, ACCOUNT);
    const shown = showNext(learning, start);
    if (!shown) throw new Error("no quote");
    const givenAt = minutes(start, 1);
    const after = await giveFeedback(learning, shown, "more", { shownAt: start, givenAt });
    expect(await deviceDb().resurfaceEvents.toArray()).toEqual([
      {
        id: expect.stringMatching(/^[0-9a-f]{8}-[0-9a-f]{4}-7/),
        skillId: resurfaceSkill("a", "q0"),
        revision: "sha256:aq0",
        feedback: "more",
        shownAt: start,
        givenAt,
        utcOffset: 60,
        unsaved: 1,
      },
    ]);
    expect(after.session.shown).toBe(1);
    expect(showNext(after, givenAt)).toBeNull();
    const again = await openSession(scheduler, minutes(start, 5), TZ, ACCOUNT);
    expect(again.session.quotes).toEqual([]);
  });
});

describe("SET-3: settings shape the session", () => {
  it("takes Cards per session as its size", async () => {
    await changeSetting("session-size", 5);
    await addSource("a", "First", 10, start);
    const { terms } = await rateAll(
      await openSession(scheduler, start, TZ, ACCOUNT),
      RATINGS.easy,
      start,
    );
    expect(terms).toHaveLength(5);
  });

  it("takes New items per day and Quotes per day", async () => {
    await changeSetting("new-per-day", 2);
    await changeSetting("quotes-per-day", 1);
    await addSource("a", "First", 10, start);
    await addQuotes("a", 5);
    const learning = await openSession(scheduler, start, TZ, ACCOUNT);
    expect(learning.session.newItems).toHaveLength(2);
    expect(learning.session.quotes).toHaveLength(1);
  });
});

describe("SRC-21: a paused source in sessions", () => {
  it("shows none of its cards, new items or quotes until the pause ends", async () => {
    await addSource("a", "Paused", 3, start);
    await addQuotes("a", 3);
    await addSource("b", "Active", 2, minutes(start, 1));
    const until = minutes(start, 60);
    await deviceDb().sources.update("a", { pausedUntil: until });

    const paused = await openSession(scheduler, start, TZ, ACCOUNT);
    expect([...paused.items.keys()].every((skillId) => skillId.startsWith("b/"))).toBe(true);
    expect(paused.session.newItems).toEqual([recallSkill("b", "i0"), recallSkill("b", "i1")]);
    expect(paused.session.quotes).toEqual([]);

    const resumed = await openSession(scheduler, until, TZ, ACCOUNT);
    expect(resumed.session.newItems).toContain(recallSkill("a", "i0"));
    expect(resumed.session.quotes.length).toBeGreaterThan(0);
  });
});

describe("DEV-17: a session starts without the whole log", () => {
  it("never reads all ratings", async () => {
    await addSource("a", "Concept", 3, new Date("2026-12-01T00:00:00Z"));
    const wholeLog = vi.spyOn(deviceDb().reviews, "toArray");
    const learning = await openSession(scheduler, start, TZ, ACCOUNT);
    expect(learning.session.newItems).toHaveLength(3);
    expect(wholeLog).not.toHaveBeenCalled();
  });
});
