import { describe, expect, it } from "vitest";
import {
  type Card,
  markedSkills,
  RATINGS,
  type ReviewEvent,
  rateAndRecord,
  recordMark,
  recordReset,
  replay,
  uuidv7,
} from "../src/index.ts";
import { at, DAY, later, MIN, scheduler } from "./helpers.ts";

describe("SCH-15: review events", () => {
  it("records the skill, revision, rating, both times and the UTC offset (DEV-13), with a UUIDv7", () => {
    const shownAt = at("2026-12-06T10:00:00Z");
    const ratedAt = later(shownAt, 8_000);
    const { event } = rateAndRecord(scheduler, {
      skillId: "feed/a/recall",
      revision: "sha256:abc",
      card: undefined,
      rating: RATINGS.good,
      shownAt,
      ratedAt,
      utcOffset: 60,
    });
    expect(event).toMatchObject({
      skillId: "feed/a/recall",
      revision: "sha256:abc",
      rating: 3,
      shownAt,
      ratedAt,
      utcOffset: 60,
    });
    expect(event.id).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
    );
  });

  it("makes UUIDv7s that sort by time", () => {
    const ids = [0, 1, 2, 1000, 86_400_000].map((ms) => uuidv7(new Date(1_765_000_000_000 + ms)));
    expect([...ids].sort()).toEqual(ids);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("makes valid ones for a clock set before 1970", () => {
    expect(uuidv7(new Date("1968-12-31T10:00:00Z"))).toMatch(
      /^0{8}-0{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
    );
  });
});

describe("SCH-30: replay and decisions converge independently", () => {
  it("agrees in all 120 arrival orders of marks, takings back, ratings and a reset", () => {
    const skillId = "feed/a/recall";
    const base = { skillId, revision: "sha256:a", utcOffset: 0 };
    const t = (minutes: number) => later(at("2026-12-06T10:00:00Z"), minutes * MIN);
    const rate = (n: number) =>
      rateAndRecord(scheduler, {
        ...base,
        card: undefined,
        rating: RATINGS.good,
        shownAt: t(n),
        ratedAt: t(n),
      });
    const first = rate(0);
    const last = rate(4);
    const reset = recordReset({ ...base, resetAt: t(3) });
    const mark = recordMark({ ...base, kind: "mark", markedAt: t(1) });
    const unmark = recordMark({ ...base, kind: "unmark", markedAt: t(1) });
    const ordered = <T>(all: readonly T[]): T[][] =>
      all.length === 0
        ? [[]]
        : all.flatMap((one, i) =>
            ordered(all.filter((_, n) => n !== i)).map((tail) => [one, ...tail]),
          );
    const one = { ...mark, id: `${mark.id.slice(0, -2)}00` };
    const two = { ...unmark, id: `${mark.id.slice(0, -2)}01` };
    for (const [a, b] of [
      [one, two],
      [
        { ...one, kind: "unmark" as const },
        { ...two, kind: "mark" as const },
      ],
    ]) {
      if (!a || !b) throw new Error("expected two decisions");
      for (const events of ordered([first.event, last.event, reset, a, b])) {
        const reviews = events.filter((event) => "rating" in event);
        const resets = events.filter((event) => "resetAt" in event);
        const marks = events.filter((event) => "markedAt" in event);
        expect(replay(scheduler, skillId, reviews, resets)).toEqual(last.card);
        expect(markedSkills(marks).has(skillId)).toBe(b.kind === "mark");
      }
    }
  });
});

describe("SCH-16: replaying the events gives the stored card", () => {
  it("rebuilds the same card from a skill's events, in any stored order", () => {
    const skillId = "feed/a/recall";
    const ratings = [
      RATINGS.good,
      RATINGS.good,
      RATINGS.again,
      RATINGS.hard,
      RATINGS.good,
      RATINGS.easy,
    ];
    let card: Card | undefined;
    let clock = at("2026-12-06T10:00:00Z");
    const events: ReviewEvent[] = [];
    for (const rating of ratings) {
      const result = rateAndRecord(scheduler, {
        skillId,
        revision: "sha256:abc",
        card,
        rating,
        shownAt: clock,
        ratedAt: later(clock, 5_000),
        utcOffset: 60,
      });
      card = result.card;
      events.push(result.event);
      clock = later(card.dueAt, 2 * MIN);
    }
    const other = rateAndRecord(scheduler, {
      skillId: "feed/b/recall",
      revision: "sha256:def",
      card: undefined,
      rating: RATINGS.again,
      shownAt: clock,
      ratedAt: clock,
      utcOffset: -300,
    }).event;

    expect(replay(scheduler, skillId, [...events].reverse().concat(other))).toEqual(card);
  });

  it("has no card without events", () => {
    expect(replay(scheduler, "feed/a/recall", [])).toBeUndefined();
  });

  it("SYNC-6: gives every device the same card from a merged log, whatever order it arrived in", () => {
    const skillId = "feed/a/recall";
    // Two devices rated the same card offline; their logs meet.
    const phone = [RATINGS.good, RATINGS.again].map(
      (rating, i) =>
        rateAndRecord(scheduler, {
          skillId,
          revision: "sha256:abc",
          card: undefined,
          rating,
          shownAt: later(at("2026-12-06T08:00:00Z"), i * DAY),
          ratedAt: later(at("2026-12-06T08:00:00Z"), i * DAY),
          utcOffset: 60,
        }).event,
    );
    const desk = [RATINGS.hard, RATINGS.easy].map(
      (rating, i) =>
        rateAndRecord(scheduler, {
          skillId,
          revision: "sha256:abc",
          card: undefined,
          rating,
          shownAt: later(at("2026-12-06T20:00:00Z"), i * DAY),
          ratedAt: later(at("2026-12-06T20:00:00Z"), i * DAY),
          utcOffset: -300,
        }).event,
    );
    const merged = [...phone, ...desk];
    const card = replay(scheduler, skillId, merged);
    expect(card).toBeDefined();
    expect(card).not.toEqual(replay(scheduler, skillId, phone));
    for (const order of [
      [...desk, ...phone],
      [...merged].reverse(),
      [desk[1], phone[0], desk[0], phone[1]],
    ]) {
      expect(
        replay(
          scheduler,
          skillId,
          order.filter((e) => e !== undefined),
        ),
      ).toEqual(card);
    }
  });
});
