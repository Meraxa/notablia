import { describe, expect, it } from "vitest";
import {
  type Card,
  introducedToday,
  RATINGS,
  type Rating,
  type ResetEvent,
  type ReviewEvent,
  rateAndRecord,
  recordReset,
  replay,
  today,
} from "../src/index.ts";
import { at, DAY, later, MIN, scheduler, TZ } from "./helpers.ts";

const SKILL = "feed/a/recall";

/** Rates a skill in turn, each rating `gap` after the last, from `start`. */
function rate(skillId: string, start: Date, ratings: Rating[], gap = 10 * MIN) {
  let card: Card | undefined;
  let clock = start;
  const events: ReviewEvent[] = [];
  for (const rating of ratings) {
    const result = rateAndRecord(scheduler, {
      skillId,
      revision: "sha256:old",
      card,
      rating,
      shownAt: clock,
      ratedAt: clock,
      utcOffset: 60,
    });
    card = result.card;
    events.push(result.event);
    clock = later(clock, gap);
  }
  return { card, events, clock };
}

function reset(skillId: string, resetAt: Date): ResetEvent {
  return recordReset({ skillId, revision: "sha256:new", resetAt, utcOffset: 60 });
}

describe("UPD-11: reset events", () => {
  it("records the skill, the new revision, when and the UTC offset, with a UUIDv7", () => {
    const resetAt = at("2026-12-12T09:00:00Z");
    const event = reset(SKILL, resetAt);
    expect(event).toMatchObject({ skillId: SKILL, revision: "sha256:new", resetAt, utcOffset: 60 });
    expect(event.id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-7/);
  });
});

describe("UPD-11, SCH-16: replaying after a reset", () => {
  it("makes the skill new again: no events after the last reset, no card", () => {
    const { events, clock } = rate(SKILL, at("2026-12-01T10:00:00Z"), [RATINGS.good, RATINGS.good]);
    expect(replay(scheduler, SKILL, events)).toBeDefined();
    expect(replay(scheduler, SKILL, events, [reset(SKILL, clock)])).toBeUndefined();
  });

  it("rebuilds the card from the events after the last reset only", () => {
    const before = rate(SKILL, at("2026-12-01T10:00:00Z"), [
      RATINGS.again,
      RATINGS.hard,
      RATINGS.again,
    ]);
    const first = reset(SKILL, before.clock);
    const middle = rate(SKILL, later(before.clock, MIN), [RATINGS.easy]);
    const second = reset(SKILL, middle.clock);
    const after = rate(SKILL, later(middle.clock, MIN), [RATINGS.good, RATINGS.good]);

    const all = [...before.events, ...middle.events, ...after.events];
    // The same card as rating only the last two, in any stored order.
    expect(replay(scheduler, SKILL, [...all].reverse(), [second, first])).toEqual(after.card);
    expect(replay(scheduler, SKILL, all, [first])).toEqual(
      replay(scheduler, SKILL, [...middle.events, ...after.events]),
    );
  });

  it("leaves other skills as they are", () => {
    const own = rate(SKILL, at("2026-12-01T10:00:00Z"), [RATINGS.good]);
    const other = rate("feed/b/recall", at("2026-12-01T10:00:00Z"), [RATINGS.good]);
    const events = [...own.events, ...other.events];
    const resets = [reset(SKILL, own.clock)];
    expect(replay(scheduler, "feed/b/recall", events, resets)).toEqual(other.card);
  });

  it("orders a review and a reset of the same moment by their IDs, as every device does", () => {
    const moment = at("2026-12-01T10:00:00Z");
    const { events } = rate(SKILL, moment, [RATINGS.good]);
    const [review] = events as [ReviewEvent];
    const before: ResetEvent = {
      ...reset(SKILL, moment),
      id: "00000000-0000-7000-8000-000000000000",
    };
    const after: ResetEvent = {
      ...reset(SKILL, moment),
      id: "ffffffff-ffff-7fff-bfff-ffffffffffff",
    };
    expect(replay(scheduler, SKILL, events, [before])).toBeDefined();
    expect(replay(scheduler, SKILL, events, [after])).toBeUndefined();
    expect(review.ratedAt).toEqual(moment);
  });
});

describe("UPD-11, SCH-7: an item started over counts as new when it is first rated again", () => {
  const morning = at("2026-12-12T08:00:00Z");

  it("counts the first rating after a reset towards today's new items", () => {
    const old = rate(SKILL, at("2026-12-01T08:00:00Z"), [RATINGS.good]);
    const started = reset(SKILL, later(morning, -MIN));
    const again = rate(SKILL, morning, [RATINGS.good, RATINGS.good]);
    const events = [...old.events, ...again.events];
    expect(introducedToday(events, morning, TZ)).toBe(0);
    expect(introducedToday(events, morning, TZ, [started])).toBe(1);
  });

  it("doesn't count a skill started over but not rated again", () => {
    const old = rate(SKILL, at("2026-12-01T08:00:00Z"), [RATINGS.good]);
    expect(introducedToday(old.events, morning, TZ, [reset(SKILL, morning)])).toBe(0);
  });

  it("counts a skill introduced, started over and introduced again on the same day twice", () => {
    const first = rate(SKILL, morning, [RATINGS.good]);
    const started = reset(SKILL, first.clock);
    const again = rate(SKILL, later(first.clock, MIN), [RATINGS.good]);
    expect(introducedToday([...first.events, ...again.events], morning, TZ, [started])).toBe(2);
  });

  it("takes the resets into Today's count of new items", () => {
    const old = rate(SKILL, later(morning, -10 * DAY), [RATINGS.good]);
    const started = reset(SKILL, later(morning, -MIN));
    const again = rate(SKILL, morning, [RATINGS.good]);
    const newItems = [{ skillId: "feed/c/recall", sourceOrder: 0, position: 2 }];
    const counts = (resets: ResetEvent[]) =>
      today({
        cards: [],
        newItems,
        events: [...old.events, ...again.events],
        resets,
        now: later(morning, MIN),
        timeZone: TZ,
        newPerDay: 1,
      });
    expect(counts([])).toEqual({ due: 0, newToday: 1, quotes: 0, skills: ["feed/c/recall"] });
    expect(counts([started])).toEqual({
      due: 0,
      newToday: 0,
      quotes: 0,
      skills: [],
      nextAt: at("2026-12-13T03:00:00Z"),
    });
  });
});
