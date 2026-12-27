import { createScheduler } from "@notablia/scheduler";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { deviceDb, type ItemRow, PAUSED_INDEFINITELY, SOURCE_DEFAULTS, type SourceRow } from "./db";
import { clearAccountData } from "./device-data";
import {
  dataApi,
  downloadSources,
  fetchFailure,
  keepStorage,
  PAGE_SIZE,
  pauseEnd,
  type SourcesApi,
  syncSources,
  type WaitingSubscription,
} from "./downloads";
import { oneAtATime } from "./one-at-a-time";

function source(feedId: string, versionId: string, itemCount: number): SourceRow {
  return {
    feedId,
    url: `https://example.com/${feedId}.json`,
    versionId,
    title: feedId,
    author: null,
    homepage: null,
    description: null,
    license: null,
    credits: null,
    itemCount,
    origin: null,
    addedAt: new Date("2026-12-06T10:00:00Z"),
    ...SOURCE_DEFAULTS,
  };
}

function item(feedId: string, versionId: string, position: number): ItemRow {
  return {
    feedId,
    itemId: `i${position}`,
    position,
    revision: `sha256:${versionId}-${position}`,
    kind: "concept",
    policy: "memorize",
    content: { term: `Term ${position} of ${versionId}`, body: "Body" },
    url: null,
  };
}

/**
 * A backend with the given subscriptions, each version holding `itemCount`
 * items, and new sources from agents that wait, whose items are all to memorize.
 */
function api(
  subscriptions: SourceRow[],
  failOn?: string,
  waiting: WaitingSubscription[] = [],
): SourcesApi & { reads: string[] } {
  const reads: string[] = [];
  return {
    reads,
    subscriptions: async () => ({ accepted: subscriptions, waiting }),
    async policies(versionId, offset, limit) {
      reads.push(`policies ${versionId}@${offset}`);
      const count = waiting.find((s) => s.versionId === versionId)?.itemCount ?? 0;
      return Array.from({ length: Math.max(0, Math.min(limit, count - offset)) }, () => "memorize");
    },
    async items(feedId, versionId, offset, limit) {
      reads.push(`${versionId}@${offset}`);
      if (versionId === failOn && offset > 0) throw new Error("connection lost");
      const count = subscriptions.find((s) => s.versionId === versionId)?.itemCount ?? 0;
      return Array.from({ length: Math.max(0, Math.min(limit, count - offset)) }, (_, i) =>
        item(feedId, versionId, offset + i),
      );
    },
  };
}

const keep = vi.fn(async () => {});

beforeEach(async () => {
  await clearAccountData();
  keep.mockClear();
});

describe("DEV-5: downloading what the device doesn't have", () => {
  it("downloads every subscribed source with all its items, page by page", async () => {
    const backend = api([source("f1", "v1", 2), source("f2", "v2", PAGE_SIZE + 5)]);
    expect(await downloadSources(backend, deviceDb(), keep)).toBe(2);
    expect(await deviceDb().sources.count()).toBe(2);
    expect(await deviceDb().items.where("feedId").equals("f2").count()).toBe(PAGE_SIZE + 5);
    expect(backend.reads).toEqual(["v1@0", "v2@0", `v2@${PAGE_SIZE}`]);
  });

  it("skips a source whose accepted version is already on the device", async () => {
    const backend = api([source("f1", "v1", 2)]);
    await downloadSources(backend, deviceDb(), keep);
    backend.reads.length = 0;
    expect(await downloadSources(backend, deviceDb(), keep)).toBe(0);
    expect(backend.reads).toEqual([]);
  });

  it("writes nothing when nothing changed, so no screen reads everything again (DEV-16)", async () => {
    const waiting = [{ ...source("f2", "w1", 3), skippedCount: 0, createdAt: new Date(0) }].map(
      ({ feedId, versionId, title, author, homepage, description, license, credits, ...rest }) => ({
        ...{ feedId, versionId, title, author, homepage, description, license, credits },
        ...{ itemCount: rest.itemCount, skippedCount: 0, createdAt: rest.createdAt },
      }),
    );
    const first = source("f1", "v1", 2);
    await downloadSources(api([first], undefined, waiting), deviceDb(), keep);
    const writes = vi.fn();
    const db = deviceDb();
    for (const table of [db.sources, db.items, db.waitingSources]) {
      table.hook("creating", writes);
      table.hook("updating", writes);
      table.hook("deleting", writes);
    }
    await downloadSources(api([first], undefined, waiting), db, keep);
    expect(writes).not.toHaveBeenCalled();
    // A change still arrives, and so does a waiting source that left.
    await downloadSources(api([{ ...first, autoUpdate: true }]), db, keep);
    expect((await db.sources.get("f1"))?.autoUpdate).toBe(true);
    expect(await db.waitingSources.count()).toBe(0);
  });
});

describe("KIND-4, KIND-5: every kind reaches the device", () => {
  it("keeps items of kinds this app doesn't learn, with their content as one object", async () => {
    const quote: ItemRow = {
      feedId: "f1",
      itemId: "q",
      position: 0,
      revision: "sha256:q",
      kind: "quote",
      policy: "resurface",
      content: { text: "Everywhere means nowhere.", work: { type: "book", title: "Letters" } },
      url: null,
    };
    const backend: SourcesApi = {
      subscriptions: async () => ({ accepted: [source("f1", "v1", 1)], waiting: [] }),
      items: async () => [quote],
      policies: async () => [],
    };
    await downloadSources(backend, deviceDb(), keep);
    expect(await deviceDb().items.toArray()).toEqual([quote]);
  });
});

describe("DEV-5, HOST-17: new sources from agents that wait", () => {
  function waiting(feedId: string, versionId: string, itemCount: number): WaitingSubscription {
    return {
      feedId,
      versionId,
      title: feedId,
      author: "Claude",
      homepage: null,
      description: null,
      license: null,
      credits: null,
      itemCount,
      skippedCount: 0,
      createdAt: new Date("2026-12-19T09:00:00Z"),
    };
  }

  it("are kept apart from the user's sources, with their items counted but not downloaded", async () => {
    const backend = api([source("f1", "v1", 1)], undefined, [
      waiting("w1", "w1-v1", PAGE_SIZE + 2),
    ]);
    await downloadSources(backend, deviceDb(), keep);
    expect(await deviceDb().sources.toCollection().primaryKeys()).toEqual(["f1"]);
    expect(await deviceDb().items.where("feedId").equals("w1").count()).toBe(0);
    expect(await deviceDb().waitingSources.get("w1")).toEqual({
      ...waiting("w1", "w1-v1", PAGE_SIZE + 2),
      policyCounts: { memorize: PAGE_SIZE + 2 },
      putOff: false,
    });
    expect(backend.reads).toEqual(["v1@0", "policies w1-v1@0", `policies w1-v1@${PAGE_SIZE}`]);
  });

  it("count their items again only for a new version, and stay put off on this device", async () => {
    await downloadSources(api([], undefined, [waiting("w1", "w1-v1", 2)]), deviceDb(), keep);
    await deviceDb().waitingSources.update("w1", { putOff: true });
    const same = api([], undefined, [waiting("w1", "w1-v1", 2)]);
    await downloadSources(same, deviceDb(), keep);
    expect(same.reads).toEqual([]);
    const newer = api([], undefined, [waiting("w1", "w1-v2", 3)]);
    await downloadSources(newer, deviceDb(), keep);
    expect(newer.reads).toEqual(["policies w1-v2@0"]);
    expect(await deviceDb().waitingSources.get("w1")).toMatchObject({
      versionId: "w1-v2",
      policyCounts: { memorize: 3 },
      putOff: true,
    });
  });

  it("leave once they no longer wait, and an added one arrives with its items", async () => {
    await downloadSources(api([], undefined, [waiting("w1", "w1-v1", 2)]), deviceDb(), keep);
    await downloadSources(api([source("w1", "w1-v1", 2)]), deviceDb(), keep);
    expect(await deviceDb().waitingSources.count()).toBe(0);
    expect(await deviceDb().items.where("feedId").equals("w1").count()).toBe(2);
  });
});

describe("DEV-6: a source's items are replaced in one transaction", () => {
  it("replaces the items of a source whose accepted version changed", async () => {
    await downloadSources(api([source("f1", "v1", 3)]), deviceDb(), keep);
    await downloadSources(api([source("f1", "v2", 2)]), deviceDb(), keep);
    const items = await deviceDb().items.where("feedId").equals("f1").sortBy("position");
    expect(items.map((i) => i.revision)).toEqual(["sha256:v2-0", "sha256:v2-1"]);
    expect((await deviceDb().sources.get("f1"))?.versionId).toBe("v2");
  });

  it("writes nothing of a source whose download fails half way", async () => {
    await downloadSources(api([source("f1", "v1", 3)]), deviceDb(), keep);
    const failing = api([source("f1", "v2", PAGE_SIZE + 1)], "v2");
    await expect(downloadSources(failing, deviceDb(), keep)).rejects.toThrow("connection lost");
    expect((await deviceDb().sources.get("f1"))?.versionId).toBe("v1");
    expect(await deviceDb().items.where("feedId").equals("f1").count()).toBe(3);
  });

  it("leaves the review log and the cards alone", async () => {
    const review = {
      id: "r1",
      skillId: "f1/i0/recall",
      revision: "sha256:v1-0",
      rating: 3 as const,
      shownAt: new Date(),
      ratedAt: new Date(),
      utcOffset: 60,
    };
    await deviceDb().reviews.add(review);
    await downloadSources(api([source("f1", "v2", 1)]), deviceDb(), keep);
    expect(await deviceDb().reviews.toArray()).toEqual([review]);
  });
});

describe("DEV-8: keeping the storage", () => {
  it("asks to keep the storage once sources have arrived, not when nothing did", async () => {
    await downloadSources(api([]), deviceDb(), keep);
    expect(keep).not.toHaveBeenCalled();
    await downloadSources(api([source("f1", "v1", 1)]), deviceDb(), keep);
    expect(keep).toHaveBeenCalledOnce();
  });

  it("asks the browser only when the storage isn't kept already", async () => {
    const persist = vi.fn(async () => true);
    await keepStorage({ persisted: async () => true, persist });
    expect(persist).not.toHaveBeenCalled();
    await keepStorage({ persisted: async () => false, persist });
    expect(persist).toHaveBeenCalledOnce();
    await expect(keepStorage(undefined)).resolves.toBeUndefined();
  });
});

describe("DEV-5: one download at a time", () => {
  it("runs once more after the current run when called meanwhile, and shares that run", async () => {
    const finish: Array<() => void> = [];
    let runs = 0;
    const sync = oneAtATime(
      () =>
        new Promise<number>((resolve) => {
          runs++;
          finish.push(() => resolve(runs));
        }),
    );
    const first = sync();
    const second = sync();
    const third = sync();
    expect(runs).toBe(1);
    expect(second).toBe(third);
    finish[0]?.();
    expect(await first).toBe(1);
    await vi.waitFor(() => expect(runs).toBe(2));
    finish[1]?.();
    expect(await second).toBe(2);
  });

  it("runs again after a failed run", async () => {
    let calls = 0;
    const sync = oneAtATime(async () => {
      calls++;
      if (calls === 1) throw new Error("offline");
      return 1;
    });
    const failing = sync();
    const next = sync();
    await expect(failing).rejects.toThrow("offline");
    expect(await next).toBe(1);
  });
});

/** A card the user has learned, for the skill. */
async function cardFor(skillId: string) {
  const scheduler = await createScheduler();
  const at = new Date("2026-12-06T10:00:00Z");
  return scheduler.rate(scheduler.newCard(skillId, at), 3, at);
}

/** A backend whose versions hold the given items. */
function versions(
  subscriptions: SourceRow[],
  byVersion: Record<string, ItemRow[]>,
): SourcesApi & { reads: string[] } {
  const reads: string[] = [];
  return {
    reads,
    subscriptions: async () => ({ accepted: subscriptions, waiting: [] }),
    async items(_feedId, versionId, offset, limit) {
      reads.push(versionId);
      return (byVersion[versionId] ?? []).slice(offset, offset + limit);
    },
    policies: async () => [],
  };
}

function concept(feedId: string, itemId: string, body: string, position = 0): ItemRow {
  return {
    feedId,
    itemId,
    position,
    revision: `sha256:${itemId}:${body}`,
    kind: "concept",
    policy: "memorize",
    content: { term: itemId, body },
    url: null,
  };
}

describe("SRC-23: sources the user no longer has", () => {
  it("leave the device with their items, and their cards stay", async () => {
    await downloadSources(api([source("f1", "v1", 2), source("f2", "v2", 1)]), deviceDb(), keep);
    await deviceDb().cards.put(await cardFor("f1/i0/recall"));
    await downloadSources(api([source("f2", "v2", 1)]), deviceDb(), keep);
    expect(await deviceDb().sources.toCollection().primaryKeys()).toEqual(["f2"]);
    expect(await deviceDb().items.where("feedId").equals("f1").count()).toBe(0);
    expect(await deviceDb().cards.get("f1/i0/recall")).toBeDefined();
  });
});

describe("HOST-14: a removed source from a file", () => {
  const fromFile = (feedId: string): SourceRow => ({
    ...source(feedId, `${feedId}-v1`, 2),
    url: null,
    origin: "file",
  });
  const review = (id: string, skillId: string) => ({
    id,
    skillId,
    revision: "sha256:r",
    rating: 3 as const,
    shownAt: new Date(),
    ratedAt: new Date(),
    utcOffset: 60,
    unsaved: 1 as const,
  });
  const studied = (id: string, skillId: string) => ({
    id,
    skillId,
    revision: "sha256:r",
    studiedAt: new Date(),
    utcOffset: 60,
  });

  it("leaves the device with its cards and events, unsaved ones too; other sources keep theirs", async () => {
    const db = deviceDb();
    await downloadSources(api([fromFile("f1"), source("f2", "v2", 1)]), db, keep);
    // f10 shares f1's first characters, not its feed ID.
    for (const skillId of ["f1/i0/recall", "f10/i0/recall", "f2/i0/recall"]) {
      await db.cards.put(await cardFor(skillId));
    }
    await db.reviews.bulkAdd([review("r1", "f1/i0/recall"), review("r2", "f2/i0/recall")]);
    await db.studyEvents.add(studied("s1", "f1/lesson/study"));

    await downloadSources(api([]), db, keep);

    expect(await db.sources.count()).toBe(0);
    expect(await db.cards.toCollection().primaryKeys()).toEqual(["f10/i0/recall", "f2/i0/recall"]);
    expect(await db.reviews.toCollection().primaryKeys()).toEqual(["r2"]);
    expect(await db.studyEvents.count()).toBe(0);
  });

  it("deletes at the next read what a session rated after the removal (DEV-7)", async () => {
    const db = deviceDb();
    await downloadSources(api([fromFile("f1")]), db, keep);
    await downloadSources(api([]), db, keep);
    // A session that started before the removal goes on rating its cards.
    await db.cards.put(await cardFor("f1/i1/recall"));
    await db.reviews.add(review("r3", "f1/i1/recall"));

    await downloadSources(api([]), db, keep);

    expect(await db.cards.count()).toBe(0);
    expect(await db.reviews.count()).toBe(0);
  });
});

describe("DEV-5: what the device keeps of each subscription", () => {
  it("keeps the pause, the switch, the last update and the failure, without downloading again", async () => {
    const plain = source("f1", "v1", 1);
    await downloadSources(api([plain]), deviceDb(), keep);
    const changed: SourceRow = {
      ...plain,
      autoUpdate: true,
      pausedUntil: new Date("2026-12-19T12:00:00Z"),
      lastUpdate: { at: new Date("2026-12-12T08:00:00Z"), added: 3, changed: 2, removed: 1 },
      failure: {
        error: "not-reachable",
        detail: "The server answered 404 Not Found.",
        since: new Date(),
      },
    };
    const backend = api([changed]);
    expect(await downloadSources(backend, deviceDb(), keep)).toBe(0);
    expect(backend.reads).toEqual([]);
    expect(await deviceDb().sources.get("f1")).toMatchObject({
      autoUpdate: true,
      pausedUntil: changed.pausedUntil,
      lastUpdate: changed.lastUpdate,
      failure: changed.failure,
    });
  });
});

describe("UPD-7: the update waiting for each source", () => {
  const accepted = [concept("f1", "a", "Alpha"), concept("f1", "b", "Beta", 1)];
  const newest = [
    concept("f1", "a", "A rewritten explanation with nothing of the old one left"),
    concept("f1", "c", "Gamma", 1),
  ];

  it("compares the newest version with the accepted copy, counting big changes by the cards", async () => {
    const subscription: SourceRow = { ...source("f1", "v1", 2), newestVersionId: "v2" };
    const backend = versions([subscription], { v1: accepted, v2: newest });
    await downloadSources(backend, deviceDb(), keep);
    expect((await deviceDb().sources.get("f1"))?.update).toEqual({
      versionId: "v2",
      added: 1,
      changed: 1,
      removed: 1,
      big: 0,
    });
    expect(await deviceDb().items.where("feedId").equals("f1").count()).toBe(2);

    // With a card for the rewritten item, it is a big change once compared again.
    await deviceDb().cards.put(await cardFor("f1/a/recall"));
    await downloadSources(
      versions([{ ...subscription, newestVersionId: "v3" }], { v3: newest }),
      deviceDb(),
      keep,
    );
    expect((await deviceDb().sources.get("f1"))?.update).toMatchObject({ versionId: "v3", big: 1 });
  });

  it("compares a version once, and keeps what Later put off", async () => {
    const subscription: SourceRow = { ...source("f1", "v1", 2), newestVersionId: "v2" };
    await downloadSources(versions([subscription], { v1: accepted, v2: newest }), deviceDb(), keep);
    await deviceDb().sources.update("f1", { laterVersionId: "v2" });
    const again = versions([subscription], { v1: accepted, v2: newest });
    await downloadSources(again, deviceDb(), keep);
    expect(again.reads).toEqual([]);
    expect(await deviceDb().sources.get("f1")).toMatchObject({
      update: { versionId: "v2" },
      laterVersionId: "v2",
    });
  });

  it("has no update once the newest version is accepted", async () => {
    const subscription: SourceRow = { ...source("f1", "v1", 2), newestVersionId: "v2" };
    await downloadSources(versions([subscription], { v1: accepted, v2: newest }), deviceDb(), keep);
    await downloadSources(
      versions([{ ...subscription, versionId: "v2" }], { v2: newest }),
      deviceDb(),
      keep,
    );
    expect(await deviceDb().sources.get("f1")).toMatchObject({ versionId: "v2", update: null });
  });
});

describe("reading subscriptions as the account sends them", () => {
  it("SRC-20: reads a pause until the user resumes as PostgreSQL's infinity", () => {
    expect(pauseEnd("infinity")).toBe(PAUSED_INDEFINITELY);
    expect(pauseEnd("2026-12-19T12:00:00+00:00")).toEqual(new Date("2026-12-19T12:00:00Z"));
    expect(pauseEnd(null)).toBeNull();
  });

  it("UPD-4: reads a failure's code and detail from JSON, with its start", () => {
    const since = "2026-12-03T08:00:00+00:00";
    expect(
      fetchFailure(
        '{"error":"not-reachable","detail":"The server answered 404 Not Found."}',
        since,
      ),
    ).toEqual({
      error: "not-reachable",
      detail: "The server answered 404 Not Found.",
      since: new Date(since),
    });
    expect(fetchFailure('{"error":"too-big"}', since)).toEqual({
      error: "too-big",
      detail: null,
      since: new Date(since),
    });
    expect(fetchFailure("not json", since)).toBeNull();
    expect(fetchFailure(null, null)).toBeNull();
  });
});

describe("SYNC-14: when the sources can't be read", () => {
  it("remembers since when, and forgets it with the next read", async () => {
    const read = vi.spyOn(dataApi, "subscriptions").mockRejectedValueOnce(new Error("unreachable"));
    await expect(syncSources()).rejects.toThrow("unreachable");
    expect((await deviceDb().failures.toArray()).map(({ what }) => what)).toEqual(["sources"]);
    read.mockResolvedValueOnce({ accepted: [], waiting: [] });
    await syncSources();
    expect(await deviceDb().failures.count()).toBe(0);
    read.mockRestore();
  });
});
