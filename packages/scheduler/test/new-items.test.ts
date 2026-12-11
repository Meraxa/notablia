import { describe, expect, it } from "vitest";
import {
  introducedToday,
  NEW_ITEMS_PER_DAY,
  newItemsForToday,
  orderNewItems,
  type ReviewEvent,
} from "../src/index.ts";
import { at, TZ } from "./helpers.ts";

const item = (skillId: string, sourceOrder: number, position: number) => ({
  skillId,
  sourceOrder,
  position,
});

const event = (skillId: string, ratedAt: string): ReviewEvent => ({
  id: `${skillId}-${ratedAt}`,
  skillId,
  revision: "sha256:x",
  rating: 3,
  shownAt: at(ratedAt),
  ratedAt: at(ratedAt),
  utcOffset: 60,
});

describe("SCH-6: new items in order", () => {
  it("takes sources in the order they were added, each in feed order", () => {
    const ordered = orderNewItems([
      item("b/2", 1, 2),
      item("a/1", 0, 1),
      item("b/0", 1, 0),
      item("a/0", 0, 0),
    ]);
    expect(ordered.map((i) => i.skillId)).toEqual(["a/0", "a/1", "b/0", "b/2"]);
  });
});

describe("SCH-7: at most 10 new items a day", () => {
  const items = Array.from({ length: 15 }, (_, i) => item(`s/${i}`, 0, i));

  it("offers 10 on a fresh day, and fewer after some were introduced", () => {
    expect(NEW_ITEMS_PER_DAY).toBe(10);
    expect(newItemsForToday(items, 0)).toHaveLength(10);
    expect(newItemsForToday(items, 7).map((i) => i.skillId)).toEqual(["s/0", "s/1", "s/2"]);
    expect(newItemsForToday(items, 12)).toEqual([]);
  });

  it("counts an item as introduced on the learning day it was first rated", () => {
    const now = at("2026-12-06T20:00:00Z");
    const events = [
      event("a", "2026-12-06T09:00:00Z"),
      event("a", "2026-12-06T09:10:00Z"),
      // Before 4:00 Berlin time, so the day before.
      event("b", "2026-12-06T02:00:00Z"),
      // First rated yesterday, rated again today: not new today.
      event("c", "2026-12-05T12:00:00Z"),
      event("c", "2026-12-06T12:00:00Z"),
      event("d", "2026-12-06T19:00:00Z"),
    ];
    expect(introducedToday(events, now, TZ)).toBe(2);
  });
});
