import { describe, expect, it } from "vitest";
import {
  candidates,
  drawOrder,
  type Feedback,
  feedbackFactor,
  quotesForToday,
  type ResurfaceEvent,
  recordFeedback,
} from "../src/index.ts";
import { at, DAY, later, TZ } from "./helpers.ts";

// 10:00 in Berlin on the learning day 2026-12-06.
const now = at("2026-12-06T09:00:00Z");
const today = "2026-12-06";
const account = "account-1";
const quotes = Array.from({ length: 10 }, (_, i) => `f/q${i}/resurface`);

let counter = 0;
function event(skillId: string, givenAt: Date, feedback: Feedback = "fine"): ResurfaceEvent {
  counter++;
  return {
    id: `e${String(counter).padStart(4, "0")}`,
    skillId,
    revision: "sha256:q",
    feedback,
    shownAt: givenAt,
    givenAt,
    utcOffset: 60,
  };
}

const daysAgo = (days: number) => later(now, -days * DAY);

describe("RES-6: resurface events", () => {
  it("records the skill, revision, feedback, both times and the UTC offset, with a UUIDv7", () => {
    const shownAt = now;
    const givenAt = later(now, 4_000);
    const recorded = recordFeedback({
      skillId: "f/q0/resurface",
      revision: "sha256:q",
      feedback: "more",
      shownAt,
      givenAt,
      utcOffset: 60,
    });
    expect(recorded).toMatchObject({
      skillId: "f/q0/resurface",
      revision: "sha256:q",
      feedback: "more",
      shownAt,
      givenAt,
      utcOffset: 60,
    });
    expect(recorded.id).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
    );
  });
});

describe("RES-1: the daily draw", () => {
  it("draws up to the number of quotes per day", () => {
    const result = quotesForToday({ quotes, events: [], account, now, timeZone: TZ });
    expect(result.left).toHaveLength(3);
    expect(new Set(result.left).size).toBe(3);
    expect(
      quotesForToday({ quotes, events: [], account, now, timeZone: TZ, perDay: 5 }).left,
    ).toHaveLength(5);
    expect(
      quotesForToday({ quotes, events: [], account, now, timeZone: TZ, perDay: 0 }).left,
    ).toEqual([]);
  });

  it("draws every quote when there are fewer", () => {
    const two = quotes.slice(0, 2);
    const { left } = quotesForToday({ quotes: two, events: [], account, now, timeZone: TZ });
    expect([...left].sort()).toEqual(two);
  });
});

describe("RES-2: a quote seen in the last 7 learning days isn't drawn", () => {
  it("leaves out quotes seen 1 to 7 learning days ago, and draws one seen 8 days ago", () => {
    const events = [
      event("f/q0/resurface", daysAgo(1)),
      event("f/q1/resurface", daysAgo(7)),
      event("f/q2/resurface", daysAgo(8)),
    ];
    const drawable = candidates({ quotes: quotes.slice(0, 3), events, day: today, timeZone: TZ });
    expect(drawable.map((c) => c.skillId)).toEqual(["f/q2/resurface"]);
  });

  it("counts learning days, which start at 4:00", () => {
    // 3:30 on December 6th belongs to December 5th, seven days after November 28th.
    const early = event("f/q0/resurface", at("2026-11-29T02:30:00Z"));
    const day = "2026-12-06";
    expect(candidates({ quotes: ["f/q0/resurface"], events: [early], day, timeZone: TZ })).toEqual([
      { skillId: "f/q0/resurface", weight: 8 },
    ]);
  });
});

describe("RES-3: weights", () => {
  it("weighs a quote by the learning days since it was last seen; never seen counts as 30", () => {
    const events = [
      event("f/q0/resurface", daysAgo(90)),
      event("f/q0/resurface", daysAgo(60)),
      event("f/q1/resurface", daysAgo(30)),
    ];
    expect(candidates({ quotes: quotes.slice(0, 3), events, day: today, timeZone: TZ })).toEqual([
      { skillId: "f/q0/resurface", weight: 60 },
      { skillId: "f/q1/resurface", weight: 30 },
      { skillId: "f/q2/resurface", weight: 30 },
    ]);
  });

  it("draws a quote twice as often when its weight is twice as high", () => {
    const pair = [
      { skillId: "a", weight: 60 },
      { skillId: "b", weight: 30 },
    ];
    let first = 0;
    const days = 6000;
    for (let i = 0; i < days; i++) {
      const day = new Date(Date.UTC(2026, 0, 1) + i * DAY).toISOString().slice(0, 10);
      if (drawOrder({ candidates: pair, account, day })[0] === "a") first++;
    }
    // Weighted draw: a comes first with probability 60 / 90.
    expect(first / days).toBeGreaterThan(0.64);
    expect(first / days).toBeLessThan(0.69);
  });
});

describe("RES-4: feedback factors", () => {
  it("starts at 1; More often doubles, Less often halves, Fine keeps it", () => {
    const q = "f/q0/resurface";
    expect(feedbackFactor([])).toBe(1);
    expect(feedbackFactor([event(q, daysAgo(3), "more")])).toBe(2);
    expect(feedbackFactor([event(q, daysAgo(3), "less")])).toBe(0.5);
    expect(feedbackFactor([event(q, daysAgo(3), "fine")])).toBe(1);
  });

  it("stays within ⅛ and 4", () => {
    const q = "f/q0/resurface";
    const more = Array.from({ length: 5 }, (_, i) => event(q, daysAgo(20 - i), "more"));
    expect(feedbackFactor(more)).toBe(4);
    // Capped at 4, one Less often brings it to 2.
    expect(feedbackFactor([...more, event(q, daysAgo(10), "less")])).toBe(2);
    const less = Array.from({ length: 5 }, (_, i) => event(q, daysAgo(20 - i), "less"));
    expect(feedbackFactor(less)).toBe(1 / 8);
  });

  it("multiplies the weight", () => {
    const events = [
      event("f/q0/resurface", daysAgo(40), "more"),
      event("f/q1/resurface", daysAgo(40), "less"),
    ];
    expect(candidates({ quotes: quotes.slice(0, 2), events, day: today, timeZone: TZ })).toEqual([
      { skillId: "f/q0/resurface", weight: 80 },
      { skillId: "f/q1/resurface", weight: 20 },
    ]);
  });
});

describe("RES-5: the draw is the same all day and on every device", () => {
  const input = { quotes, account, timeZone: TZ };

  it("is the same at any time of the learning day", () => {
    const morning = quotesForToday({ ...input, events: [], now: at("2026-12-06T03:01:00Z") });
    const night = quotesForToday({ ...input, events: [], now: at("2026-12-07T02:59:00Z") });
    expect(night.left).toEqual(morning.left);
  });

  it("ignores events from today, and the order events arrive in", () => {
    const past = [
      event("f/q8/resurface", daysAgo(10), "more"),
      event("f/q9/resurface", daysAgo(20), "less"),
    ];
    const order = (events: ResurfaceEvent[]) =>
      drawOrder({
        candidates: candidates({ quotes, events, day: today, timeZone: TZ }),
        account,
        day: today,
      });
    // Feedback given today on another device arrives.
    const fromToday = event("f/q5/resurface", later(now, -60_000), "more");
    expect(order([fromToday, ...[...past].reverse()])).toEqual(order(past));
  });

  it("differs between accounts and between days", () => {
    const draws = new Set(
      ["account-1", "account-2", "account-3", "account-4"].map((name) =>
        quotesForToday({ ...input, account: name, events: [], now }).left.join(),
      ),
    );
    expect(draws.size).toBeGreaterThan(1);
    const tomorrow = quotesForToday({ ...input, events: [], now: later(now, DAY) });
    expect(tomorrow.left).not.toEqual(quotesForToday({ ...input, events: [], now }).left);
  });

  it("keeps the other quotes' order when a quote is added", () => {
    const order = drawOrder({
      candidates: quotes.map((skillId) => ({ skillId, weight: 30 })),
      account,
      day: today,
    });
    const withNew = drawOrder({
      candidates: [...quotes, "f/new/resurface"].map((skillId) => ({ skillId, weight: 30 })),
      account,
      day: today,
    });
    expect(withNew.filter((q) => q !== "f/new/resurface")).toEqual(order);
  });
});

describe("RES-7: today's quotes", () => {
  it("are the drawn quotes without feedback today", () => {
    const { left: drawn } = quotesForToday({ quotes, events: [], account, now, timeZone: TZ });
    const [first, ...rest] = drawn;
    const done = event(first ?? "", later(now, 60_000));
    const result = quotesForToday({
      quotes,
      events: [done],
      account,
      now: later(now, 120_000),
      timeZone: TZ,
    });
    expect(result).toEqual({ left: rest, done: 1 });
  });
});

describe("RES-8: changing Quotes per day", () => {
  it("adds quotes to the day's draw or cuts it, without reshuffling", () => {
    const three = quotesForToday({
      quotes,
      events: [],
      account,
      now,
      timeZone: TZ,
      perDay: 3,
    }).left;
    const five = quotesForToday({ quotes, events: [], account, now, timeZone: TZ, perDay: 5 }).left;
    const one = quotesForToday({ quotes, events: [], account, now, timeZone: TZ, perDay: 1 }).left;
    expect(five.slice(0, 3)).toEqual(three);
    expect(one).toEqual(three.slice(0, 1));
  });

  it("counts the quotes done today towards the new number", () => {
    const drawn = quotesForToday({
      quotes,
      events: [],
      account,
      now,
      timeZone: TZ,
      perDay: 3,
    }).left;
    const done = drawn.map((q, i) => event(q, later(now, (i + 1) * 60_000)));
    const later_ = later(now, 3_600_000);
    expect(
      quotesForToday({ quotes, events: done, account, now: later_, timeZone: TZ, perDay: 2 }),
    ).toEqual({
      left: [],
      done: 3,
    });
    const four = quotesForToday({
      quotes,
      events: done,
      account,
      now: later_,
      timeZone: TZ,
      perDay: 4,
    });
    const expected = quotesForToday({ quotes, events: [], account, now, timeZone: TZ, perDay: 4 })
      .left[3];
    expect(four).toEqual({ left: [expected], done: 3 });
  });
});
