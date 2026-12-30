import { createScheduler, RATINGS, type Rating, rateAndRecord } from "@notablia/scheduler";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { deviceDb, PAUSED_INDEFINITELY, recallSkill, SOURCE_DEFAULTS } from "./db";
import { clearAccountData, recordResets, recordReview } from "./device-data";
import { changeSetting } from "./settings";
import { newItemsOf, readDayEvents, readStart } from "./start";

const ACCOUNT = "account-1";
const TZ = "Europe/Berlin";
const now = new Date("2026-12-06T10:00:00Z");
const scheduler = await createScheduler();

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
      revision: `sha256:${position}`,
      kind: "concept",
      policy: "memorize",
      content: { term: `Term ${position}`, body: "Body" },
      url: null,
    })),
  );
}

async function rate(feedId: string, itemId: string, at: Date, rating: Rating = RATINGS.good) {
  const { event, card } = rateAndRecord(scheduler, {
    skillId: recallSkill(feedId, itemId),
    revision: "sha256:r",
    card: undefined,
    rating,
    shownAt: at,
    ratedAt: at,
    utcOffset: 60,
  });
  await recordReview(event, card);
}

beforeEach(() => clearAccountData());

describe("SCH-8: the home page's learning data", () => {
  it("lists sources in the order they were added", async () => {
    await addSource("b", "Second", 2, new Date("2026-12-02T00:00:00Z"));
    await addSource("a", "First", 3, new Date("2026-12-01T00:00:00Z"));
    const data = await readStart(now, ACCOUNT, TZ);
    expect(data.sources).toEqual([
      expect.objectContaining({ feedId: "a", title: "First", itemCount: 3 }),
      expect.objectContaining({ feedId: "b", title: "Second", itemCount: 2 }),
    ]);
  });

  it("offers at most 10 new items a day, and fewer after some were introduced today (SCH-7)", async () => {
    await addSource("a", "Notes", 14, now);
    expect((await readStart(now, ACCOUNT, TZ)).newToday).toBe(10);
    await rate("a", "i0", new Date("2026-12-06T09:00:00Z"));
    await rate("a", "i1", new Date("2026-12-06T09:01:00Z"));
    const data = await readStart(now, ACCOUNT, TZ);
    expect(data.newToday).toBe(8);
  });

  it("counts due cards, and says when the next one comes once nothing is left", async () => {
    await addSource("a", "Notes", 1, now);
    await rate("a", "i0", new Date("2026-12-06T09:55:00Z"));
    // Rated Good once, the new card comes back after its 10-minute learning step.
    const soon = await readStart(now, ACCOUNT, TZ);
    expect(soon).toMatchObject({
      due: 0,
      newToday: 0,
      next: { when: "today", in: { amount: 5, unit: "min" } },
    });
    const later = await readStart(new Date("2026-12-06T12:00:00Z"), ACCOUNT, TZ);
    expect(later).toMatchObject({ due: 1, newToday: 0, next: null });
  });

  it("has nothing next without sources", async () => {
    expect(await readStart(now, ACCOUNT, TZ)).toEqual({
      sources: [],
      due: 0,
      newToday: 0,
      quotes: null,
      next: null,
      allPaused: false,
      updates: [],
      waiting: [],
      courses: [],
      course: null,
      newUsedUp: false,
      forecast: expect.arrayContaining([expect.objectContaining({ count: 0 })]),
      answeredToday: false,
    });
  });
});

describe("KIND-5: items this app doesn't learn", () => {
  it("aren't counted as new items", async () => {
    await addSource("a", "Notes", 2, now);
    await deviceDb().items.put({
      feedId: "a",
      itemId: "video",
      position: 2,
      revision: "sha256:v",
      kind: "video",
      policy: "memorize",
      content: { title: "A film" },
      url: null,
    });
    expect((await readStart(now, ACCOUNT, TZ)).newToday).toBe(2);
  });
});

describe("KIND-8: reference items and policy changes", () => {
  /** Gives item `itemId` of source `a` the policy `policy`, as a new version would. */
  async function setPolicy(itemId: string, policy: string) {
    await deviceDb().items.update(["a", itemId], { policy });
  }

  it("doesn't count reference items as new items", async () => {
    await addSource("a", "Notes", 3, now);
    await setPolicy("i1", "reference");
    expect((await readStart(now, ACCOUNT, TZ)).newToday).toBe(2);
  });

  it("stops counting a card whose item becomes a reference item, and counts it again once it is memorized again", async () => {
    await addSource("a", "Notes", 1, now);
    await rate("a", "i0", new Date("2026-12-06T09:55:00Z"));
    const later = new Date("2026-12-06T12:00:00Z");
    expect((await readStart(later, ACCOUNT, TZ)).due).toBe(1);

    await setPolicy("i0", "reference");
    expect(await readStart(later, ACCOUNT, TZ)).toMatchObject({ due: 0, newToday: 0, next: null });
    // The card stays on the device.
    expect(await deviceDb().cards.get(recallSkill("a", "i0"))).toBeDefined();

    await setPolicy("i0", "memorize");
    expect(await readStart(later, ACCOUNT, TZ)).toMatchObject({ due: 1, newToday: 0 });
  });
});

describe("SCH-8: quotes and settings on Today", () => {
  async function addQuotes(count: number) {
    await deviceDb().items.bulkPut(
      Array.from({ length: count }, (_, i) => ({
        feedId: "a",
        itemId: `q${i}`,
        position: 100 + i,
        revision: `sha256:q${i}`,
        kind: "quote",
        policy: "resurface",
        content: { text: `Quote ${i}`, work: { type: "book", title: "A book" } },
        url: null,
      })),
    );
  }

  it("counts today's quotes once the user has quotes, up to Quotes per day", async () => {
    await addSource("a", "Notes", 0, now);
    expect((await readStart(now, ACCOUNT, TZ)).quotes).toBeNull();
    await addQuotes(5);
    expect((await readStart(now, ACCOUNT, TZ)).quotes).toBe(3);
    await changeSetting("quotes-per-day", 1);
    expect((await readStart(now, ACCOUNT, TZ)).quotes).toBe(1);
  });

  it("HOME-8: gives each source its scheduled cards and quotes, not its inventory", async () => {
    await addSource("a", "First", 3, new Date("2026-12-01T00:00:00Z"));
    await addSource("b", "Second", 3, new Date("2026-12-02T00:00:00Z"));
    await addSource("c", "Reference", 1, new Date("2026-12-03T00:00:00Z"));
    await deviceDb().items.update(["c", "i0"], { policy: "reference" });
    await rate("b", "i0", new Date("2026-12-05T10:00:00Z"));
    await addQuotes(5);
    await changeSetting("new-per-day", 2);
    await changeSetting("quotes-per-day", 1);
    const data = await readStart(now, ACCOUNT, TZ);
    expect(data).toMatchObject({ due: 1, newToday: 2, quotes: 1 });
    expect(data.sources.map(({ feedId, today }) => [feedId, today])).toEqual([
      ["a", 2],
      ["b", 2],
      ["c", 0],
    ]);
  });

  it("offers New items per day new items", async () => {
    await addSource("a", "Notes", 14, now);
    await changeSetting("new-per-day", 4);
    expect((await readStart(now, ACCOUNT, TZ)).newToday).toBe(4);
  });
});

describe("SRC-21, SRC-22, SRC-26: paused sources", () => {
  const nextWeek = new Date("2026-12-13T10:00:00Z");

  it("count for nothing while paused, and come back with their due cards when the pause ends", async () => {
    await addSource("a", "Paused", 3, now);
    await addSource("b", "Active", 2, new Date("2026-12-07T00:00:00Z"));
    await rate("a", "i0", new Date("2026-12-01T09:00:00Z"));
    await deviceDb().sources.update("a", { pausedUntil: nextWeek });

    const paused = await readStart(now, ACCOUNT, TZ);
    expect(paused).toMatchObject({ due: 0, newToday: 2, allPaused: false });
    // Still listed in Library.
    expect(paused.sources.map((source) => source.feedId)).toEqual(["a", "b"]);

    // The pause ends by the device's clock: its overdue card and new items are back.
    const after = await readStart(nextWeek, ACCOUNT, TZ);
    expect(after).toMatchObject({ due: 1, newToday: 4 });
  });

  it("says when every source is paused, until the user resumes", async () => {
    await addSource("a", "Notes", 2, now);
    await deviceDb().sources.update("a", { pausedUntil: PAUSED_INDEFINITELY });
    expect(await readStart(now, ACCOUNT, TZ)).toMatchObject({
      due: 0,
      newToday: 0,
      allPaused: true,
    });
    await deviceDb().sources.update("a", { pausedUntil: null });
    expect((await readStart(now, ACCOUNT, TZ)).allPaused).toBe(false);
  });
});

describe("UPD-11: items started over", () => {
  it("count towards today's new items again when they are first rated again", async () => {
    await addSource("a", "Notes", 14, now);
    await rate("a", "i0", new Date("2026-12-01T09:00:00Z"));
    expect((await readStart(now, ACCOUNT, TZ)).newToday).toBe(10);
    await recordResets(
      [{ skills: [recallSkill("a", "i0")], revision: "sha256:new" }],
      new Date("2026-12-06T08:00:00Z"),
    );
    await rate("a", "i0", new Date("2026-12-06T09:00:00Z"));
    expect((await readStart(now, ACCOUNT, TZ)).newToday).toBe(9);
  });
});

describe("SRC-20: a source as its screen shows it", () => {
  it("counts its items by policy and says whether it is paused now", async () => {
    await addSource("a", "Notes", 3, now);
    await deviceDb().items.update(["a", "i2"], { policy: "reference" });
    await deviceDb().sources.update("a", {
      pausedUntil: new Date("2026-12-07T10:00:00Z"),
      autoUpdate: true,
    });
    const [source] = (await readStart(now, ACCOUNT, TZ)).sources;
    expect(source).toMatchObject({
      url: "https://example.com/a.json",
      policyCounts: { memorize: 2, reference: 1 },
      autoUpdate: true,
      paused: true,
    });
    const [later] = (await readStart(new Date("2026-12-07T10:00:00Z"), ACCOUNT, TZ)).sources;
    expect(later?.paused).toBe(false);
  });
});

describe("DEV-17: Today reads only the events it needs", () => {
  it("reads the skills rated today with their history, and leaves the rest of the log", async () => {
    await addSource("a", "Concepts", 4, new Date("2026-12-01T00:00:00Z"));
    await rate("a", "i0", new Date("2026-12-02T10:00:00Z"));
    await rate("a", "i0", new Date("2026-12-06T09:00:00Z"));
    await rate("a", "i1", new Date("2026-12-02T10:00:00Z"));
    // 3:30 in Berlin still belongs to yesterday (SCH-4).
    await rate("a", "i2", new Date("2026-12-06T02:30:00Z"));
    const db = deviceDb();
    const [sources, items, cards] = await Promise.all([
      db.sources.toArray(),
      db.items.toArray(),
      db.cards.toArray(),
    ]);
    const events = await readDayEvents(newItemsOf(sources, items, cards), now, TZ);
    expect(events.map((event) => event.skillId)).toEqual([
      recallSkill("a", "i0"),
      recallSkill("a", "i0"),
    ]);
    const wholeLog = vi.spyOn(db.reviews, "toArray");
    // Rated again today, but introduced on an earlier day (SCH-7).
    await changeSetting("new-per-day", 1);
    expect((await readStart(now, ACCOUNT, TZ)).newUsedUp).toBe(false);
    expect(wholeLog).not.toHaveBeenCalled();
  });
});

describe("STAT-10, STAT-11: Library states", () => {
  it("keeps paused sources in added order and counts only supported memorize items", async () => {
    await addSource("b", "Second", 3, new Date("2026-12-02T00:00:00Z"));
    await addSource("a", "First", 3, new Date("2026-12-01T00:00:00Z"));
    await deviceDb().items.update(["a", "i1"], { policy: "reference" });
    await deviceDb().items.update(["a", "i2"], { kind: "video" });
    await deviceDb().sources.update("b", { pausedUntil: PAUSED_INDEFINITELY });
    const yesterday = new Date("2026-12-05T10:00:00Z");
    await rate("b", "i0", yesterday, RATINGS.easy);
    await rate("b", "i1", yesterday);
    expect(
      (await readStart(now, ACCOUNT, TZ)).sources.map(({ feedId, states }) => [feedId, states]),
    ).toEqual([
      ["a", { known: 0, learning: 0, notStarted: 1 }],
      ["b", { known: 1, learning: 1, notStarted: 1 }],
    ]);
  });

  it("keeps a source without memorize items in Library, without a states bar", async () => {
    await addSource("a", "Notes", 1, now);
    await addSource("quotes", "Quotes", 1, now);
    await deviceDb().items.update(["quotes", "i0"], {
      kind: "quote",
      policy: "resurface",
      content: { text: "Words" },
    });
    await rate("a", "i0", now);
    const sources = (await readStart(now, ACCOUNT, TZ)).sources;
    expect(sources.find(({ feedId }) => feedId === "quotes")?.states).toBeNull();
  });
});
