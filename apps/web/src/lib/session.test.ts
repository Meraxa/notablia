import { createScheduler, NEW_ITEMS_PER_DAY, RATINGS, type Rating } from "@notablia/scheduler";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { deviceDb, recallSkill } from "./db";
import { clearAccountData } from "./device-data";
import { type Learning, openSession, rateShown, showNext } from "./session";

const TZ = "Europe/Berlin";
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
    itemCount: items,
    addedAt,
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

/** Rates every card shown with `rating`, a minute apart, until the session is done. */
async function rateAll(learning: Learning, rating: Rating, from: Date) {
  let at = from;
  const terms: string[] = [];
  for (let shown = showNext(learning, at); shown; shown = showNext(learning, at)) {
    terms.push(shown.item.term);
    learning = await rateShown(learning, shown, rating, { shownAt: at, ratedAt: minutes(at, 1) });
    at = minutes(at, 1);
    if (terms.length > 100) throw new Error("the session doesn't end");
  }
  return { learning, terms, at };
}

beforeEach(() => clearAccountData());

describe("SCH-9: a session's cards", () => {
  it("starts with today's new items: sources in the order added, each in feed order, at most 10", async () => {
    await addSource("b", "Second", 8, new Date("2026-12-02T00:00:00Z"));
    await addSource("a", "First", 3, new Date("2026-12-01T00:00:00Z"));
    const learning = await openSession(scheduler, start, TZ);
    expect(learning.session.newItems).toHaveLength(NEW_ITEMS_PER_DAY);
    expect(learning.session.newItems.slice(0, 4)).toEqual([
      recallSkill("a", "i0"),
      recallSkill("a", "i1"),
      recallSkill("a", "i2"),
      recallSkill("b", "i0"),
    ]);
    expect(showNext(learning, start)?.item).toEqual({
      skillId: recallSkill("a", "i0"),
      revision: "sha256:a0",
      source: "First",
      term: "First 0",
      body: "Body 0",
      url: "https://example.com/0",
    });
  });

  it("leaves out the new items already introduced today (SCH-7)", async () => {
    await addSource("a", "First", 12, start);
    const first = await openSession(scheduler, start, TZ);
    const shown = showNext(first, start);
    if (!shown) throw new Error("no card");
    await rateShown(first, shown, RATINGS.easy, { shownAt: start, ratedAt: start });
    const again = await openSession(scheduler, minutes(start, 5), TZ);
    expect(again.session.newItems).toHaveLength(NEW_ITEMS_PER_DAY - 1);
    expect(again.session.newItems[0]).toBe(recallSkill("a", "i1"));
  });

  it("keeps the items it started with when a download replaces them (DEV-7)", async () => {
    await addSource("a", "First", 2, start);
    const learning = await openSession(scheduler, start, TZ);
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
    expect(showNext(learning, start)?.item.term).toBe("First 0");
  });

  it("skips cards whose item is no longer on the device", async () => {
    await addSource("a", "First", 1, start);
    const first = await openSession(scheduler, start, TZ);
    const shown = showNext(first, start);
    if (!shown) throw new Error("no card");
    await rateShown(first, shown, RATINGS.again, { shownAt: start, ratedAt: start });
    await deviceDb().items.clear();
    const later = await openSession(scheduler, minutes(start, 5), TZ);
    expect(showNext(later, minutes(start, 5))).toBeNull();
  });
});

describe("SCH-2: the rating buttons' intervals", () => {
  it("shows a new card's learning steps", async () => {
    await addSource("a", "First", 1, start);
    const intervals = showNext(await openSession(scheduler, start, TZ), start)?.intervals;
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
    const learning = await openSession(scheduler, start, TZ);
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
      await openSession(scheduler, start, TZ),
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
    const { terms } = await rateAll(await openSession(scheduler, start, TZ), RATINGS.easy, start);
    expect(terms).toEqual(["First 0", "First 1"]);
  });
});

describe("KIND-5: items this app doesn't learn", () => {
  it("leaves them out of the session, but keeps them on the device", async () => {
    await addSource("a", "First", 1, start);
    await deviceDb().items.bulkPut([
      {
        feedId: "a",
        itemId: "quote",
        position: 1,
        revision: "sha256:q",
        kind: "quote",
        policy: "resurface",
        content: { text: "Everywhere means nowhere.", work: { type: "book", title: "Letters" } },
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
    const learning = await openSession(scheduler, start, TZ);
    expect(learning.session.newItems).toEqual([recallSkill("a", "i0")]);
    expect([...learning.items.keys()]).toEqual([recallSkill("a", "i0")]);
    expect(await deviceDb().items.count()).toBe(3);
  });
});
