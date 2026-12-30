import { describe, expect, it } from "vitest";
import { type NewItem, nextReview, RATINGS, type ReviewEvent, today } from "../src/index.ts";
import { at, DAY, later, MIN, rated, TZ } from "./helpers.ts";

const now = at("2026-12-06T10:00:00Z"); // 11:00 in Berlin

function newItems(count: number): NewItem[] {
  return Array.from({ length: count }, (_, i) => ({
    skillId: `f/${i}/recall`,
    sourceOrder: 0,
    position: i,
  }));
}

function events(count: number, ratedAt: Date): ReviewEvent[] {
  return Array.from({ length: count }, (_, i) => ({
    id: `e${i}`,
    skillId: `old/${i}/recall`,
    revision: "sha256:r",
    rating: RATINGS.good,
    shownAt: ratedAt,
    ratedAt,
    utcOffset: 60,
  }));
}

describe("SCH-8: the counts in Your cards", () => {
  it("counts due cards and today's new items", () => {
    const due = rated("a/recall", at("2026-11-01T10:00:00Z"), [RATINGS.good]);
    const result = today({ cards: [due], newItems: newItems(12), events: [], now, timeZone: TZ });
    expect(result).toEqual({
      due: 1,
      newToday: 10,
      quotes: 0,
      skills: ["a/recall", ...newItems(10).map(({ skillId }) => skillId)],
    });
  });

  it("counts only the new items left after today's introductions (SCH-7)", () => {
    const result = today({
      cards: [],
      newItems: newItems(12),
      events: events(7, later(now, -60 * MIN)),
      now,
      timeZone: TZ,
    });
    expect(result.newToday).toBe(3);
    expect(result.skills).toEqual(newItems(3).map(({ skillId }) => skillId));
  });

  it("SCH-26: counts no marked card or new item, nor names one as what comes next", () => {
    const due = rated("a/recall", at("2026-11-01T10:00:00Z"), [RATINGS.good]);
    const soon = rated("b/recall", now, [RATINGS.again]);
    const fresh = newItems(2);
    const marked = new Set(["a/recall", "b/recall", ...fresh.map(({ skillId }) => skillId)]);
    const input = { cards: [due, soon], newItems: fresh, events: [], now, timeZone: TZ };
    expect(today({ ...input, marked })).toEqual({
      due: 0,
      newToday: 0,
      quotes: 0,
      skills: [],
      nextAt: undefined,
    });
  });

  it("with nothing left today, gives the earliest due card", () => {
    const card = rated("a/recall", now, [RATINGS.again]); // back in a minute
    const result = today({ cards: [card], newItems: [], events: [], now, timeZone: TZ });
    expect(result).toEqual({ due: 0, newToday: 0, quotes: 0, skills: [], nextAt: card.dueAt });
  });

  it("with new items left for later days, gives tomorrow's 4:00 if no card is due earlier", () => {
    const result = today({
      cards: [],
      newItems: newItems(3),
      events: events(10, now),
      now,
      timeZone: TZ,
    });
    expect(result).toEqual({
      due: 0,
      newToday: 0,
      quotes: 0,
      skills: [],
      nextAt: at("2026-12-07T03:00:00Z"),
    });
  });

  it("gives no next time with nothing to learn at all", () => {
    expect(today({ cards: [], newItems: [], events: [], now, timeZone: TZ })).toEqual({
      due: 0,
      newToday: 0,
      quotes: 0,
      skills: [],
    });
  });

  it("uses New items per day (SCH-7)", () => {
    const result = today({
      cards: [],
      newItems: newItems(12),
      events: [],
      now,
      timeZone: TZ,
      newPerDay: 4,
    });
    expect(result.newToday).toBe(4);
    expect(result.skills).toEqual(newItems(4).map(({ skillId }) => skillId));
    const none = today({
      cards: [],
      newItems: newItems(12),
      events: [],
      now,
      timeZone: TZ,
      newPerDay: 0,
    });
    // With no new items a day, none will come tomorrow either.
    expect(none).toEqual({ due: 0, newToday: 0, quotes: 0, skills: [] });
  });

  it("counts today's quotes, and with only quotes for later days gives tomorrow's 4:00", () => {
    const base = { cards: [], newItems: [], events: [], now, timeZone: TZ };
    expect(today({ ...base, quotesLeft: 2, quoteCount: 5 })).toEqual({
      due: 0,
      newToday: 0,
      quotes: 2,
      skills: [],
    });
    expect(today({ ...base, quotesLeft: 0, quoteCount: 5 })).toEqual({
      due: 0,
      newToday: 0,
      quotes: 0,
      skills: [],
      nextAt: at("2026-12-07T03:00:00Z"),
    });
  });
});

describe("SCH-13: when the next review comes", () => {
  it("says how long until a review later today", () => {
    expect(nextReview(later(now, 10 * MIN), now, TZ)).toEqual({
      when: "today",
      in: { amount: 10, unit: "min" },
    });
    expect(nextReview(later(now, 3 * 60 * MIN), now, TZ)).toEqual({
      when: "today",
      in: { amount: 3, unit: "h" },
    });
  });

  it("counts learning days: before 4:00 is still today, from 4:00 it is tomorrow", () => {
    // 03:30 in Berlin the next morning still belongs to today's learning day.
    expect(nextReview(at("2026-12-07T02:30:00Z"), now, TZ).when).toBe("today");
    expect(nextReview(at("2026-12-07T03:00:00Z"), now, TZ)).toEqual({ when: "tomorrow" });
  });

  it("gives whole learning days further ahead", () => {
    expect(nextReview(later(now, 3 * DAY), now, TZ)).toEqual({ when: "later", days: 3 });
  });
});
