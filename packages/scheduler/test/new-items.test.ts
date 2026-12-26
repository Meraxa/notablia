import { describe, expect, it } from "vitest";
import {
  introducedToday,
  NEW_ITEMS_PER_DAY,
  type NewItem,
  otherDirection,
  planDay,
  type Rating,
  type ResetEvent,
  type ReviewEvent,
  replay,
  skillsToPlanWith,
} from "../src/index.ts";
import { at, DAY, later, scheduler, TZ } from "./helpers.ts";

const now = at("2026-12-06T20:00:00Z");
/** What a day introduces of these items, after `events`. */
const plan = (newItems: readonly NewItem[], events: ReviewEvent[] = [], newPerDay?: number) =>
  planDay({
    cards: [],
    newItems,
    events,
    now,
    timeZone: TZ,
    ...(newPerDay === undefined ? {} : { newPerDay }),
  }).newItems;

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
  it("lets the sources take turns, the one added first beginning, each in feed order", () => {
    const items = [
      item("b/2", 1, 2),
      item("a/1", 0, 1),
      item("b/0", 1, 0),
      item("a/0", 0, 0),
      item("a/2", 0, 2),
    ];
    expect(plan(items)).toEqual(["a/0", "b/0", "a/1", "b/2", "a/2"]);
  });

  it("doesn't let a long source hold back one added later", () => {
    const long = Array.from({ length: 6000 }, (_, i) => item(`long/${i}`, 0, i));
    const late = Array.from({ length: 3 }, (_, i) => item(`late/${i}`, 1, i));
    const today = plan([...long, ...late]);
    expect(today).toHaveLength(10);
    expect(today.filter((id) => id.startsWith("late/"))).toHaveLength(3);
  });

  it("goes on with the source that introduced the fewest today, also in a later session", () => {
    const items = [item("a/5", 0, 5), item("a/6", 0, 6), item("b/0", 1, 0), item("b/1", 1, 1)];
    const earlier = [
      event("a/3", "2026-12-06T09:00:00Z"),
      event("a/4", "2026-12-06T09:01:00Z"),
      // Introduced yesterday: no turn of today.
      event("b/9", "2026-12-05T09:00:00Z"),
    ];
    expect(plan(items, earlier)).toEqual(["b/0", "b/1", "a/5", "a/6"]);
  });
});

describe("SCH-7: at most 10 new items a day", () => {
  const items = Array.from({ length: 15 }, (_, i) => item(`s/${i}`, 0, i));

  it("offers 10 on a fresh day, and fewer after some were introduced", () => {
    expect(NEW_ITEMS_PER_DAY).toBe(10);
    const introduced = (count: number) =>
      Array.from({ length: count }, (_, i) => event(`old/${i}`, "2026-12-06T09:00:00Z"));
    expect(plan(items)).toHaveLength(10);
    expect(plan(items, introduced(7))).toEqual(["s/0", "s/1", "s/2"]);
    expect(plan(items, introduced(12))).toEqual([]);
    expect(plan(items, [], 4)).toHaveLength(4);
    expect(plan(items, [], 0)).toEqual([]);
  });

  it("counts an item as introduced on the learning day it was first rated", () => {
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

describe("DEV-17: a day is planned without the whole log", () => {
  /** Numbers from 0 to 1, the same in every run (mulberry32). */
  function numbers(seed: number) {
    let state = seed;
    return () => {
      state = (state + 0x6d2b79f5) | 0;
      let t = Math.imul(state ^ (state >>> 15), 1 | state);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  it("gives the same plan from the skills it asks for, whatever happened before", () => {
    let shorter = 0;
    let secondDirections = 0;
    for (let seed = 0; seed < 300; seed++) {
      const random = numbers(seed);
      const below = (n: number) => Math.floor(random() * n);
      // Two sources: words in both directions, and concepts.
      const skills = ["a", "b"].flatMap((feed, sourceOrder) =>
        Array.from({ length: 12 }, (_, position) =>
          (position % 4 === 3 ? ["recall"] : ["understand", "produce"]).map((name) => ({
            skillId: `${feed}/w${position}/${name}`,
            sourceOrder,
            position,
          })),
        ).flat(),
      );
      // Half of the time near today, where the plan looks closest.
      const moment = () => later(now, -(random() < 0.5 ? below(2 * DAY) : below(40 * DAY)));
      const any = () => skills[below(skills.length)]?.skillId ?? "";
      const events: ReviewEvent[] = Array.from({ length: 10 + below(50) }, (_, i) => {
        const ratedAt = moment();
        const rating = (1 + below(4)) as Rating;
        return { ...event(any(), ratedAt.toISOString()), id: `e${i}`, rating };
      });
      const resets: ResetEvent[] = Array.from({ length: below(6) }, (_, i) => ({
        id: `r${i}`,
        skillId: any(),
        revision: "sha256:y",
        resetAt: moment(),
        utcOffset: 60,
      }));
      const cards = skills.flatMap(
        ({ skillId }) => replay(scheduler, skillId, events, resets) ?? [],
      );
      const known = new Set(cards.map((card) => card.cardId));
      const newItems = skills.filter(({ skillId }) => !known.has(skillId));

      const needed = skillsToPlanWith(
        events.filter(({ ratedAt }) => ratedAt >= at("2026-12-06T03:00:00Z")),
        newItems,
      );
      const some = events.filter(({ skillId }) => needed.has(skillId));
      const input = { cards, newItems, resets, now, timeZone: TZ, newPerDay: 1 + below(20) };
      const planned = planDay({ ...input, events: some });
      expect(planned, `seed ${seed}`).toEqual(planDay({ ...input, events }));
      expect(introducedToday(some, now, TZ, resets)).toBe(introducedToday(events, now, TZ, resets));
      if (some.length < events.length) shorter++;
      if (planned.newItems.some((id) => known.has(otherDirection(id) ?? ""))) secondDirections++;
    }
    // The logs cover what matters: most reads are shorter, and second directions come up.
    expect(shorter).toBeGreaterThan(200);
    expect(secondDirections).toBeGreaterThan(50);
  });
});
