import { describe, expect, it } from "vitest";
import {
  availableAt,
  dayStart,
  dueCheck,
  isDue,
  learningDay,
  nextDueAt,
  RATINGS,
} from "../src/index.ts";
import { at, later, MIN, rated, scheduler, TZ } from "./helpers.ts";

describe("SCH-4: a learning day starts at 4:00", () => {
  it("counts the night until 4:00 to the previous day", () => {
    // Berlin is UTC+1 in December.
    expect(learningDay(at("2026-12-06T02:59:59Z"), TZ)).toBe("2026-12-05");
    expect(learningDay(at("2026-12-06T03:00:00Z"), TZ)).toBe("2026-12-06");
    expect(learningDay(at("2026-12-06T22:30:00Z"), TZ)).toBe("2026-12-06");
  });

  it("follows the device's time zone", () => {
    const instant = at("2026-12-06T08:00:00Z");
    expect(learningDay(instant, "Europe/Berlin")).toBe("2026-12-06");
    expect(learningDay(instant, "America/Los_Angeles")).toBe("2026-12-05");
    expect(learningDay(instant, "Pacific/Auckland")).toBe("2026-12-06");
    expect(learningDay(at("2026-12-06T16:00:00Z"), "Pacific/Auckland")).toBe("2026-12-07");
  });

  it("starts a day at 4:00 local time, across daylight saving changes", () => {
    expect(dayStart("2026-12-06", TZ).toISOString()).toBe("2026-12-06T03:00:00.000Z");
    expect(dayStart("2026-07-06", TZ).toISOString()).toBe("2026-07-06T02:00:00.000Z");
    // Clocks change at 2:00 and 3:00 local in the EU, before the day starts.
    expect(dayStart("2026-03-29", TZ).toISOString()).toBe("2026-03-29T02:00:00.000Z");
    expect(dayStart("2026-10-25", TZ).toISOString()).toBe("2026-10-25T03:00:00.000Z");
    expect(dayStart("2026-12-06", "America/New_York").toISOString()).toBe(
      "2026-12-06T09:00:00.000Z",
    );
  });

  it("makes every instant's day start at or before it", () => {
    for (let h = 0; h < 48; h++) {
      const instant = new Date(Date.UTC(2026, 2, 28, h, 30));
      const start = dayStart(learningDay(instant, TZ), TZ);
      expect(start.getTime()).toBeLessThanOrEqual(instant.getTime());
      expect(instant.getTime() - start.getTime()).toBeLessThan(25 * 3_600_000);
    }
  });
});

describe("SCH-5: when a card is due", () => {
  it("says the same for many cards at once, also around a clock change", () => {
    const review = rated("f/a/recall", at("2026-01-01T09:00:00Z"), [4]);
    const learning = rated("f/b/recall", at("2026-01-01T09:00:00Z"), [1]);
    for (const middle of ["2026-03-29T02:00:00Z", "2026-10-25T03:00:00Z", "2026-12-06T12:00:00Z"]) {
      const times = Array.from({ length: 121 }, (_, i) => later(at(middle), (i - 60) * 37 * MIN));
      const cards = times.flatMap((dueAt) => [
        { ...review, dueAt },
        { ...learning, dueAt },
      ]);
      for (const now of times) {
        const due = cards.filter((card) => availableAt(card, TZ) <= now);
        expect(cards.filter(dueCheck(now, TZ))).toEqual(due);
      }
      const available = cards.map((card) => availableAt(card, TZ).getTime());
      expect(nextDueAt(cards, TZ)?.getTime()).toBe(Math.min(...available));
    }
  });

  const start = at("2026-12-06T10:00:00Z");

  it("is due in learning once its due time has passed", () => {
    const card = rated("f/a/recall", start, [RATINGS.good]);
    expect(isDue(card, new Date(card.dueAt.getTime() - 1), TZ)).toBe(false);
    expect(isDue(card, card.dueAt, TZ)).toBe(true);
  });

  it("is due in review from 4:00 on the day of its due time", () => {
    const card = rated("f/a/recall", start, [RATINGS.easy]);
    const day = learningDay(card.dueAt, TZ);
    expect(availableAt(card, TZ)).toEqual(dayStart(day, TZ));
    expect(isDue(card, new Date(dayStart(day, TZ).getTime() - 1), TZ)).toBe(false);
    expect(isDue(card, dayStart(day, TZ), TZ)).toBe(true);
  });

  it("never counts a new card as due", () => {
    expect(isDue(scheduler.newCard("f/a/recall", start), at("2030-01-01T00:00:00Z"), TZ)).toBe(
      false,
    );
  });
});
