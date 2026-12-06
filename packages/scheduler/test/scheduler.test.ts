import { describe, expect, it } from "vitest";
import { interval, RATINGS, SETTINGS } from "../src/index.ts";
import { at, DAY, later, MIN, scheduler } from "./helpers.ts";

const now = at("2026-12-06T10:00:00Z");

describe("FSRS settings", () => {
  it("pins the model, retention, steps, maximum interval and fuzz", () => {
    expect(SETTINGS).toMatchObject({
      version: "FSRS-7",
      desiredRetention: 0.9,
      learningSteps: ["1m", "10m"],
      relearningSteps: ["10m"],
      maximumInterval: 36_500,
      enableFuzz: true,
      allowModelOverride: false,
    });
  });
});

describe("SCH-1: four ratings", () => {
  it("are the FSRS grades 1 to 4", () => {
    expect(RATINGS).toEqual({ again: 1, hard: 2, good: 3, easy: 4 });
  });

  it("take a new card through the learning steps: 1 min, about 6 min, 10 min", () => {
    const card = scheduler.newCard("feed/a/recall", now);
    const intervals = scheduler.preview(card, now).map((p) => interval(p.intervalMs));
    expect(intervals.slice(0, 3)).toEqual([
      { amount: 1, unit: "min" },
      { amount: 6, unit: "min" },
      { amount: 10, unit: "min" },
    ]);
    expect(intervals[3]?.unit).toMatch(/^(d|mo)$/);
  });

  it("graduates a card rated Good at both steps to review in days", () => {
    let card = scheduler.rate(scheduler.newCard("feed/a/recall", now), RATINGS.good, now);
    expect(card.scheduleStatus).toBe("learning");
    const ratedAt = card.dueAt;
    card = scheduler.rate(card, RATINGS.good, ratedAt);
    expect(card.scheduleStatus).toBe("review");
    expect(card.dueAt.getTime() - ratedAt.getTime()).toBeGreaterThan(DAY);
  });

  it("relearns a forgotten review card in 10 min", () => {
    let card = scheduler.rate(scheduler.newCard("feed/a/recall", now), RATINGS.easy, now);
    const ratedAt = card.dueAt;
    card = scheduler.rate(card, RATINGS.again, ratedAt);
    expect(card.scheduleStatus).toBe("learning");
    expect(card.lapses).toBe(1);
    expect(card.dueAt.getTime() - ratedAt.getTime()).toBe(10 * MIN);
  });

  it("doesn't change the card it rates", () => {
    const card = scheduler.newCard("feed/a/recall", now);
    const copy = structuredClone(card);
    scheduler.rate(card, RATINGS.good, now);
    expect(card).toEqual(copy);
  });

  it("spreads cards learned together over neighbouring days (fuzz)", () => {
    const dues = new Set<number>();
    for (let i = 0; i < 20; i++) {
      let card = scheduler.rate(scheduler.newCard(`feed/${i}/recall`, now), RATINGS.good, now);
      card = scheduler.rate(card, RATINGS.good, later(now, 10 * MIN));
      dues.add(card.dueAt.getTime());
    }
    expect(dues.size).toBeGreaterThan(1);
  });
});

describe("SCH-2: interval labels", () => {
  it.each([
    [30_000, 1, "min"],
    [MIN, 1, "min"],
    [6 * MIN, 6, "min"],
    [59 * MIN, 59, "min"],
    [59.7 * MIN, 1, "h"],
    [3 * 60 * MIN, 3, "h"],
    [23.4 * 60 * MIN, 23, "h"],
    [23.6 * 60 * MIN, 1, "d"],
    [4 * DAY, 4, "d"],
    [30 * DAY, 30, "d"],
    [31 * DAY, 1, "mo"],
    [61 * DAY, 2, "mo"],
    [330 * DAY, 11, "mo"],
    [350 * DAY, 1, "y"],
    [365 * DAY, 1, "y"],
    [1.5 * 365 * DAY, 1.5, "y"],
    [36_500 * DAY, 100, "y"],
  ])("%d ms is %d %s", (ms, amount, unit) => {
    expect(interval(ms)).toEqual({ amount, unit });
  });
});
