import { Dexie } from "dexie";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { closeDeviceDb, DATABASE_NAME, deviceDb, SOURCE_DEFAULTS, utcOffset, WAITING } from "./db";
import { clearAccountData } from "./device-data";
import { readMarked } from "./marks";
import { type EventsApi, fetchEvents, uploads } from "./sync";

beforeEach(() => clearAccountData());
afterEach(() => {
  vi.restoreAllMocks();
});

describe("DEV-13: the device's offset from UTC", () => {
  it("is in minutes east of UTC", () => {
    vi.spyOn(Date.prototype, "getTimezoneOffset").mockReturnValue(-60);
    expect(utcOffset(new Date())).toBe(60);
    vi.spyOn(Date.prototype, "getTimezoneOffset").mockReturnValue(300);
    expect(utcOffset(new Date())).toBe(-300);
  });

  it("is 0 in UTC, not -0", () => {
    vi.spyOn(Date.prototype, "getTimezoneOffset").mockReturnValue(0);
    expect(Object.is(utcOffset(new Date()), 0)).toBe(true);
  });
});

describe("KIND-4: upgrading a database from version 1", () => {
  it("moves a concept's term and body into its content, and adds the offset to reviews", async () => {
    vi.spyOn(Date.prototype, "getTimezoneOffset").mockReturnValue(-60);
    closeDeviceDb();
    const v1 = new Dexie(DATABASE_NAME);
    v1.version(1).stores({
      sources: "feedId, addedAt",
      items: "[feedId+itemId], feedId",
      reviews: "id, skillId, ratedAt",
      cards: "cardId",
    });
    const ratedAt = new Date("2026-12-06T10:00:00Z");
    await v1.table("items").put({
      feedId: "f",
      itemId: "a",
      position: 0,
      revision: "sha256:a",
      kind: "concept",
      term: "Term",
      body: "Body",
      url: null,
    });
    await v1.table("reviews").put({
      id: "r1",
      skillId: "f/a/recall",
      revision: "sha256:a",
      rating: 3,
      shownAt: ratedAt,
      ratedAt,
    });
    v1.close();

    expect(await deviceDb().items.toArray()).toEqual([
      {
        feedId: "f",
        itemId: "a",
        position: 0,
        revision: "sha256:a",
        kind: "concept",
        policy: "memorize",
        content: { term: "Term", body: "Body" },
        url: null,
      },
    ]);
    expect(await deviceDb().reviews.get("r1")).toMatchObject({ rating: 3, utcOffset: 60 });
  });
});

describe("UPD-7, SRC-20: upgrading a database from version 6", () => {
  it("gives each source the state of a source nothing happened to", async () => {
    closeDeviceDb();
    const v6 = new Dexie(DATABASE_NAME);
    v6.version(6).stores({
      sources: "feedId, addedAt",
      items: "[feedId+itemId], feedId",
      reviews: "id, skillId, ratedAt, unsaved",
      resurfaceEvents: "id, skillId, givenAt, unsaved",
      cards: "cardId",
      settings: "name",
      searchHistory: "[feedId+itemId], openedAt",
      sync: "key",
    });
    const before = {
      feedId: "f",
      url: "https://example.com/learn.json",
      versionId: "v1",
      title: "Notes",
      author: null,
      homepage: null,
      itemCount: 1,
      addedAt: new Date("2026-12-06T10:00:00Z"),
    };
    await v6.table("sources").put(before);
    v6.close();

    expect(await deviceDb().sources.get("f")).toEqual({
      ...before,
      ...SOURCE_DEFAULTS,
      description: null,
      license: null,
      credits: null,
      origin: null,
    });
    expect(await deviceDb().resetEvents.count()).toBe(0);
  });
});

describe("SYNC-5: upgrading a database from version 11", () => {
  it("fetches the whole log once more, and stays loaded", async () => {
    closeDeviceDb();
    const v11 = new Dexie(DATABASE_NAME);
    v11.version(11).stores({
      sources: "feedId, addedAt",
      items: "[feedId+itemId], feedId",
      reviews: "id, skillId, ratedAt, unsaved",
      resurfaceEvents: "id, skillId, givenAt, unsaved",
      resetEvents: "id, skillId, resetAt, unsaved",
      studyEvents: "id, skillId, studiedAt, unsaved",
      cards: "cardId",
      settings: "name",
      searchHistory: "[feedId+itemId], openedAt",
      removedSources: "feedId",
      waitingSources: "feedId",
      sync: "key",
    });
    await v11.table("sync").put({ key: "events", fetched: 120, loaded: true });
    await v11.table("reviews").put({ id: "r1", skillId: "f/a/recall", unsaved: 1 });
    v11.close();

    expect(await deviceDb().sync.get("events")).toEqual({
      key: "events",
      fetched: 0,
      loaded: true,
    });
    // What the device hasn't uploaded yet stays marked (SYNC-1).
    expect(await deviceDb().reviews.where("unsaved").equals(1).count()).toBe(1);
  });
});

describe("HOST-6: upgrading a database from version 10", () => {
  it("marks every source without an address as one from a file", async () => {
    closeDeviceDb();
    const v10 = new Dexie(DATABASE_NAME);
    v10.version(10).stores({
      sources: "feedId, addedAt",
      items: "[feedId+itemId], feedId",
      reviews: "id, skillId, ratedAt, unsaved",
      resurfaceEvents: "id, skillId, givenAt, unsaved",
      resetEvents: "id, skillId, resetAt, unsaved",
      studyEvents: "id, skillId, studiedAt, unsaved",
      cards: "cardId",
      settings: "name",
      searchHistory: "[feedId+itemId], openedAt",
      removedSources: "feedId",
      sync: "key",
    });
    await v10.table("sources").bulkPut([
      { feedId: "file", url: null },
      { feedId: "feed", url: "https://example.com/learn.json" },
    ]);
    v10.close();

    expect((await deviceDb().sources.get("file"))?.origin).toBe("file");
    expect((await deviceDb().sources.get("feed"))?.origin).toBeNull();
    expect(await deviceDb().waitingSources.count()).toBe(0);
  });
});

describe("UP-9: upgrading a database from version 12", () => {
  it("knows of no upload of any source yet", async () => {
    closeDeviceDb();
    const v12 = new Dexie(DATABASE_NAME);
    v12.version(12).stores({ sources: "feedId, addedAt", sync: "key" });
    await v12.table("sources").put({ feedId: "file", url: null, origin: "file" });
    v12.close();
    expect((await deviceDb().sources.get("file"))?.uploadedAt).toBeNull();
  });
});

describe("DEV-20, SYNC-16: upgrading a database from version 17", () => {
  it("keeps a pending rating and rereads once, recovering a mark the old app passed over", async () => {
    closeDeviceDb();
    const old = new Dexie(DATABASE_NAME);
    old.version(17).stores({
      sources: "feedId, addedAt",
      items: "[feedId+itemId], feedId",
      reviews: "id, skillId, ratedAt, unsaved",
      resurfaceEvents: "id, skillId, givenAt, unsaved",
      resetEvents: "id, skillId, resetAt, unsaved",
      studyEvents: "id, skillId, studiedAt, unsaved",
      cards: "cardId",
      settings: "name",
      searchHistory: "[feedId+itemId], openedAt",
      removedSources: "feedId",
      waitingSources: "feedId",
      sync: "key",
      media: "sha256",
      pausedWays: "way",
      seenHints: "hint",
      failures: "what",
    });
    const date = new Date("2026-12-06T10:00:00Z");
    const rating = {
      id: "local-rating",
      skillId: "f/a/recall",
      revision: "sha256:a",
      rating: 3,
      ratedAt: date,
      shownAt: date,
      utcOffset: 60,
      unsaved: WAITING,
    };
    const { unsaved: _, ...saved } = { ...rating, id: "remote-rating", skillId: "f/b/recall" };
    await old.table("reviews").bulkAdd([rating, saved]);
    await old.table("cards").add({ cardId: saved.skillId, dueAt: date });
    await old.table("sync").add({ key: "events", fetched: 2, loaded: true });
    old.close();

    const db = deviceDb();
    const remote = {
      number: 2,
      id: "remote-mark",
      kind: "mark",
      skill_id: rating.skillId,
      revision: rating.revision,
      rating: null,
      feedback: null,
      shown_at: date.toISOString(),
      answered_at: date.toISOString(),
      utc_offset: 60,
    };
    // Another device started an item over after rating it; the old app passed over the reset.
    const reset = {
      ...remote,
      number: 1,
      id: "remote-reset",
      kind: "reset",
      skill_id: saved.skillId,
      answered_at: "2026-12-06T11:00:00Z",
    };
    const fetch = vi.fn<EventsApi["fetch"]>(async (after) => (after < 2 ? [reset, remote] : []));
    const api = { fetch, save: vi.fn<EventsApi["save"]>() };
    await fetchEvents(api, db);
    expect(await db.markEvents.get(remote.id)).toMatchObject({
      kind: "mark",
      skillId: rating.skillId,
    });
    expect([...(await readMarked(db))]).toEqual([rating.skillId]);
    expect(await db.reviews.get(rating.id)).toEqual(rating);
    expect(await db.cards.toArray()).toEqual([]);
    expect(await uploads(WAITING, db)).toEqual([
      {
        id: rating.id,
        kind: "review",
        skill_id: rating.skillId,
        revision: rating.revision,
        rating: 3,
        feedback: null,
        shown_at: date.toISOString(),
        answered_at: date.toISOString(),
        utc_offset: 60,
      },
    ]);
    closeDeviceDb();
    await fetchEvents(api);
    expect(fetch.mock.calls.map(([after]) => after)).toEqual([0, 2]);
  });
});

describe("DEV-20: upgrading a database from version 18", () => {
  it("knows the marked skills, and keeps every event and what still has to go up", async () => {
    closeDeviceDb();
    const v18 = new Dexie(DATABASE_NAME);
    v18.version(18).stores({
      reviews: "id, skillId, ratedAt, unsaved",
      resetEvents: "id, skillId, resetAt, unsaved",
      markEvents: "id, skillId, markedAt, unsaved",
      cards: "cardId",
      sync: "key",
    });
    const time = (minutes: number) => new Date(Date.UTC(2026, 11, 28, 8, minutes));
    const decision = (id: string, skillId: string, kind: string, minutes: number) => ({
      ...{ id, skillId, kind, revision: "sha256:a", markedAt: time(minutes), utcOffset: 60 },
    });
    const marks = [
      decision("m1", "f/a/understand", "mark", 1),
      { ...decision("m2", "f/a/produce", "mark", 1), unsaved: WAITING },
      decision("m3", "f/b/recall", "mark", 1),
      { ...decision("m4", "f/b/recall", "unmark", 2), unsaved: WAITING },
    ];
    await v18.table("markEvents").bulkAdd(marks);
    const rating = {
      ...{ id: "r1", skillId: "f/a/understand", revision: "sha256:a", rating: 3 },
      ...{ shownAt: time(0), ratedAt: time(0), utcOffset: 60, unsaved: WAITING },
    };
    await v18.table("reviews").add(rating);
    await v18.table("sync").add({ key: "events", fetched: 7, loaded: true });
    v18.close();

    const db = deviceDb();
    expect([...(await readMarked(db))]).toEqual(["f/a/produce", "f/a/understand"]);
    expect(await db.takenBack.get("f/b/recall")).toMatchObject({
      kind: "unmark",
      id: "m4",
    });
    expect(await db.markEvents.toArray()).toEqual(marks);
    expect(await db.reviews.toArray()).toEqual([rating]);
    expect((await uploads(WAITING, db)).map(({ id }) => id).sort()).toEqual(["m2", "m4", "r1"]);
    // Nothing has to be fetched again.
    expect(await db.sync.get("events")).toEqual({ key: "events", fetched: 7, loaded: true });
  });
});

describe("MEDIA-10: upgrading a database from version 16", () => {
  it("forgets the sounds it held itself, whose files are kept elsewhere now", async () => {
    closeDeviceDb();
    const v16 = new Dexie(DATABASE_NAME);
    v16.version(16).stores({ media: "sha256", sync: "key" });
    await v16.table("media").put({ sha256: "a", type: "audio/mpeg", bytes: new ArrayBuffer(1) });
    v16.close();
    expect(await deviceDb().media.count()).toBe(0);
    expect(await deviceDb().failures.count()).toBe(0);
  });
});
