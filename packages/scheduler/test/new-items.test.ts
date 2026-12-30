import { describe, expect, it } from "vitest";
import {
  introducedToday,
  NEW_ITEMS_PER_DAY,
  type NewItem,
  nextCard,
  otherDirection,
  planDay,
  planSessionNewItems,
  planSourceDay,
  type Rating,
  type ResetEvent,
  type ReviewEvent,
  replay,
  skillsToPlanWith,
} from "../src/index.ts";
import { at, DAY, later, MIN, rated, scheduler, TZ } from "./helpers.ts";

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

describe("SCH-32: an item started over is new", () => {
  it("comes up again in its place, also on the day it was introduced on", () => {
    const events = [event("a/0", "2026-12-06T09:00:00Z")];
    const resets: ResetEvent[] = [
      {
        ...{ id: "r", skillId: "a/0", revision: "sha256:x", utcOffset: 60 },
        resetAt: at("2026-12-06T10:00:00Z"),
      },
    ];
    expect(replay(scheduler, "a/0", events, resets)).toBeUndefined();
    const newItems = [item("a/1", 0, 1), item("a/0", 0, 0)];
    const input = { cards: [], newItems, resets, now, timeZone: TZ, newPerDay: 3 };
    // Its introduction this morning still counts for the day (SCH-7).
    expect(planDay({ ...input, events }).newItems).toEqual(["a/0", "a/1"]);
    const again = [...events, event("a/0", "2026-12-06T11:00:00Z")];
    expect(introducedToday(again, now, TZ, resets)).toBe(2);
  });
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

describe("SCH-19 to SCH-23: one source plans against the shared day", () => {
  const fresh = (count: number) =>
    Array.from({ length: count }, (_, i) => item(`own/${i}/recall`, 0, i));
  const introduced = (count: number) =>
    Array.from({ length: count }, (_, i) => event(`other/${i}/recall`, "2026-12-06T09:00:00Z"));
  const build = { cards: [], quotes: [], events: [], now, timeZone: TZ, size: 5 };

  it("uses the last six slots even though four were used by other sources (SCH-20)", () => {
    const { session } = planSourceDay({ ...build, newItems: fresh(12), events: introduced(4) });
    expect(session.newItems).toEqual(fresh(6).map(({ skillId }) => skillId));
  });

  it.each([0, 1, 6, 10, 13])("limits the offer for %i remaining items (SCH-21)", (count) => {
    const { readiness, session } = planSourceDay({
      ...build,
      newItems: fresh(count),
      newPerDay: 0,
    });
    expect(readiness).toEqual(
      count === 0
        ? { kind: "none", nextAt: undefined }
        : { kind: "extra", count: Math.min(count, 10) },
    );
    expect(nextCard(session, now)).toBeUndefined();
  });

  it("offers extras even when the shared limit has already been exceeded (SCH-7, SCH-21)", () => {
    const plan = planSourceDay({ ...build, newItems: fresh(8), events: introduced(11) });
    expect(plan.readiness).toEqual({ kind: "extra", count: 8 });
    expect(nextCard(plan.session, now)).toBeUndefined();
  });

  it.each([19, 20, 21])(
    "prefers learning due in %i minutes only within SCH-11 (SCH-21)",
    (minutes) => {
      const card = { ...rated("own/learn/recall", now, [1]), dueAt: later(now, minutes * MIN) };
      const plan = planSourceDay({
        ...build,
        cards: [card],
        newItems: fresh(1),
        newPerDay: 0,
      });
      expect(plan.readiness.kind).toBe(minutes <= 20 ? "ready" : "extra");
      expect(nextCard(plan.session, now)?.skillId).toBe(minutes <= 20 ? card.cardId : undefined);
      const noExtra = planSourceDay({
        ...build,
        cards: [card],
        newItems: [],
        newPerDay: 0,
      });
      if (minutes > 20) expect(noExtra.readiness).toEqual({ kind: "none", nextAt: card.dueAt });
    },
  );

  it("neither shows nor offers the word whose other direction was rated today (VOC-3)", () => {
    const first = "own/word/understand";
    const second = "own/word/produce";
    const input = {
      ...build,
      cards: [rated(first, now, [4])],
      newItems: [item(second, 0, 0)],
      events: [event(first, now.toISOString())],
    };
    expect(nextCard(planSourceDay(input).session, now)).toBeUndefined();
    expect(planSourceDay({ ...input, newPerDay: 0 }).readiness.kind).toBe("none");
  });

  it("uses the usual second-direction turns in an extra batch (VOC-4, SCH-22)", () => {
    const first = "own/word/understand";
    const second = "own/word/produce";
    const yesterday = "2026-12-05T05:30:00Z";
    const newItems = [item(second, 0, 0), ...fresh(3)];
    const { session } = planSourceDay({
      ...build,
      cards: [rated(first, at(yesterday), [4])],
      events: [event(first, yesterday)],
      newItems,
      newPerDay: 0,
      extra: { kind: "offer", count: 4 },
    });
    expect(session.newItems.slice(0, 3)).toEqual(["own/0/recall", second, "own/1/recall"]);
  });

  it.each([0, 10])(
    "revalidates offers and expires batches at 4:00 with limit %i (SCH-22)",
    (newPerDay) => {
      // In December, 03:00 UTC is 04:00 in TZ.
      const before = at("2026-12-07T02:59:59Z");
      const after = at("2026-12-07T03:00:00Z");
      const input = { ...build, newItems: fresh(12), events: introduced(11), newPerDay };
      const offered = { kind: "offer", count: 8 } as const;
      const accepted = planSourceDay({ ...input, now: before, extra: offered });
      expect(accepted.session.newItems).toHaveLength(8);
      expect(accepted.batch?.day).toBe("2026-12-06");

      const continued = planSourceDay({
        ...input,
        now: after,
        extra: { kind: "continue", batch: { day: "2026-12-06", remaining: 3 } },
      });
      expect(continued.batch).toBeUndefined();
      expect(continued.session.newItems).toHaveLength(newPerDay);
      expect(continued.readiness.kind).toBe(newPerDay === 0 ? "extra" : "ready");

      const clickedLate = planSourceDay({
        ...input,
        now: after,
        newItems: fresh(6),
        extra: offered,
      });
      expect(clickedLate.session.newItems).toHaveLength(6);
      expect(clickedLate.batch?.day).toBe(newPerDay === 0 ? "2026-12-07" : undefined);
    },
  );
});

describe("SCH-26, SCH-27: marked items in the plan", () => {
  const TODAY = "2026-12-06T09:00:00Z";
  const own = (count: number) =>
    Array.from({ length: count }, (_, i) => item(`own/${i}/recall`, 0, i));
  const ids = (from: number, to: number) =>
    own(to)
      .slice(from)
      .map(({ skillId }) => skillId);

  it("passes over marked new items, and gives back what was rated today and marked", () => {
    const events = ids(0, 4).map((id) => event(id, TODAY));
    const input = { cards: [], newItems: own(30).slice(4), events, now, timeZone: TZ };
    expect(planDay(input).newItems).toEqual(ids(4, 10));
    // Two rated today, whenever they were marked, and two new ones.
    const marked = new Set([...ids(0, 2), ...ids(4, 6)]);
    expect(planDay({ ...input, marked }).newItems).toEqual(ids(6, 14));
    expect(introducedToday(events, now, TZ, [], marked)).toBe(2);
  });

  it("keeps marked cards and new items out of one source's round, its offer and its next review", () => {
    const due = rated("own/due/recall", at("2026-11-01T10:00:00Z"), [3]);
    const input = {
      cards: [due],
      newItems: own(3),
      events: [],
      quotes: [],
      size: 20,
      now,
      timeZone: TZ,
    };
    const all = new Set([due.cardId, ...ids(0, 3)]);
    const none = { kind: "none", nextAt: undefined };
    expect(planSourceDay({ ...input, marked: all }).readiness).toEqual(none);
    expect(planSourceDay({ ...input, marked: all, newPerDay: 0 }).readiness).toEqual(none);
    expect(
      planSourceDay({ ...input, marked: new Set([due.cardId, ...ids(0, 1)]), newPerDay: 0 })
        .readiness,
    ).toEqual({ kind: "extra", count: 2 });
  });

  it("fills a running round's batch again after a mark, also on a day whose limit is used up", () => {
    const day = "2026-12-06";
    const input = { cards: new Map(), newItems: own(20), events: [], now, timeZone: TZ };
    const batch = { day, remaining: 3 };
    const marked = new Set(ids(0, 1));
    expect(planSessionNewItems({ ...input, marked, newPerDay: 0 }, batch)).toEqual({
      newItems: ids(1, 4),
      usingBatch: true,
    });
    // Neither the batch of another day nor none adds to the limit.
    for (const other of [{ day: "2026-12-05", remaining: 3 }, undefined]) {
      expect(planSessionNewItems({ ...input, marked, newPerDay: 0 }, other).newItems).toEqual([]);
    }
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
      // In every other log, some items are marked, a word in both directions (VOC-32).
      const markedItems = new Set(
        seed % 2 === 0 ? [] : Array.from({ length: below(12) }, () => `w${below(12)}`),
      );
      const marked = new Set(
        skills.flatMap(({ skillId }) =>
          markedItems.has(skillId.split("/")[1] ?? "") ? [skillId] : [],
        ),
      );

      const needed = skillsToPlanWith(
        events.filter(({ ratedAt }) => ratedAt >= at("2026-12-06T03:00:00Z")),
        newItems,
        marked,
      );
      const some = events.filter(({ skillId }) => needed.has(skillId));
      const newPerDay = 1 + below(20);
      const input = { cards, newItems, resets, marked, now, timeZone: TZ, newPerDay };
      const planned = planDay({ ...input, events: some });
      expect(planned, `seed ${seed}`).toEqual(planDay({ ...input, events }));
      expect(planned.newItems.filter((id) => marked.has(id))).toEqual([]);
      // A running session plans the same new items from the cards of their words (SCH-27).
      const byId = new Map(cards.map((card) => [card.cardId, card]));
      expect(
        planSessionNewItems({ ...input, cards: byId, events: some }).newItems,
        `seed ${seed}`,
      ).toEqual(planned.newItems);
      expect(introducedToday(some, now, TZ, resets, marked)).toBe(
        introducedToday(events, now, TZ, resets, marked),
      );
      if (some.length < events.length) shorter++;
      if (planned.newItems.some((id) => known.has(otherDirection(id) ?? ""))) secondDirections++;
    }
    // The logs cover what matters: most reads are shorter, and second directions come up.
    expect(shorter).toBeGreaterThan(200);
    expect(secondDirections).toBeGreaterThan(50);
  });
});
