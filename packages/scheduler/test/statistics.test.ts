import { describe, expect, it } from "vitest";
import {
  type Feedback,
  forecast,
  history,
  itemStates,
  learningDay,
  quoteCounts,
  RATINGS,
  type Rating,
  type ResetEvent,
  type ResurfaceEvent,
  type ReviewEvent,
  recalls,
} from "../src/index.ts";
import { at, DAY, later, MIN, rated, TZ } from "./helpers.ts";

const now = at("2026-12-23T10:00:00Z"); // 11:00 in Berlin
const { again, hard, good, easy } = RATINGS;

let count = 0;
function id(): string {
  count++;
  return `e${String(count).padStart(6, "0")}`;
}

function review(skillId: string, ratedAt: Date, rating: Rating = good, utcOffset = 60) {
  const event: ReviewEvent = {
    id: id(),
    skillId,
    revision: "sha256:r",
    rating,
    shownAt: ratedAt,
    ratedAt,
    utcOffset,
  };
  return event;
}

function quote(givenAt: Date, feedback: Feedback = "fine", utcOffset = 60) {
  const event: ResurfaceEvent = {
    id: id(),
    skillId: "f/q/resurface",
    revision: "sha256:r",
    feedback,
    shownAt: givenAt,
    givenAt,
    utcOffset,
  };
  return event;
}

function reset(skillId: string, resetAt: Date): ResetEvent {
  return { id: id(), skillId, revision: "sha256:new", resetAt, utcOffset: 60 };
}

const daysAgo = (days: number) => later(now, -days * DAY);
const recallsOf = (reviews: ReviewEvent[], resets: ResetEvent[] = []) =>
  recalls({ reviews, resets, now, timeZone: TZ });
/** The days with cards, without the empty ones. */
const historyOf = (reviews: ReviewEvent[], feedback: ResurfaceEvent[] = [], timeZone = TZ) =>
  history({ reviews, feedback, now, timeZone }).filter((entry) => entry.count > 0);

describe("STAT-5: what counts as a recall", () => {
  it("counts a skill's first rating on a later day, not its first ever nor repeats that day", () => {
    const result = recallsOf([
      review("a", daysAgo(5)),
      review("a", later(daysAgo(5), 10 * MIN)),
      review("a", daysAgo(3), again),
      review("a", later(daysAgo(3), 10 * MIN), good),
      review("a", daysAgo(1), hard),
    ]);
    expect(result).toEqual({ total: 2, remembered: 1 });
  });

  it("takes every rating but Again as remembered", () => {
    const reviews = [again, hard, good, easy].flatMap((rating) => [
      review(`s${rating}`, daysAgo(4)),
      review(`s${rating}`, daysAgo(2), rating),
    ]);
    expect(recallsOf(reviews)).toEqual({ total: 4, remembered: 3 });
  });

  it("starts over after a reset: the next rating is no recall, the one on a later day is", () => {
    const reviews = [
      review("a", daysAgo(9)),
      review("a", daysAgo(5)),
      review("a", daysAgo(2), again),
    ];
    expect(recallsOf(reviews)).toEqual({ total: 2, remembered: 1 });
    expect(recallsOf(reviews, [reset("a", daysAgo(3))])).toEqual({ total: 1, remembered: 1 });
    expect(recallsOf(reviews, [reset("a", daysAgo(7))])).toEqual({ total: 1, remembered: 0 });
    expect(recallsOf(reviews, [reset("b", daysAgo(3))])).toEqual({ total: 2, remembered: 1 });
  });

  it("covers today and the 29 days before, also when the rating before is older", () => {
    expect(recallsOf([review("a", daysAgo(200)), review("a", daysAgo(29))]).total).toBe(1);
    expect(recallsOf([review("a", daysAgo(200)), review("a", daysAgo(30))]).total).toBe(0);
    expect(recallsOf([review("a", daysAgo(1)), review("a", now)]).total).toBe(1);
  });

  it("goes by when cards were rated, not by the order events arrive in (SYNC-6)", () => {
    const reviews = [
      review("a", daysAgo(1), good),
      review("a", daysAgo(3), again),
      review("a", daysAgo(5), good),
    ];
    expect(recallsOf(reviews)).toEqual({ total: 2, remembered: 1 });
  });

  it("takes a rating after midnight but before 4:00 as the same day", () => {
    const evening = at("2026-12-20T22:00:00Z"); // 23:00 in Berlin
    expect(recallsOf([review("a", evening), review("a", at("2026-12-21T02:59:00Z"))]).total).toBe(
      0,
    );
    expect(recallsOf([review("a", evening), review("a", at("2026-12-21T03:00:00Z"))]).total).toBe(
      1,
    );
  });
});

describe("STAT-7: the history", () => {
  it("gives 30 days, oldest first and today last, the empty ones with 0", () => {
    const days = history({ reviews: [], feedback: [], now, timeZone: TZ });
    expect(days).toHaveLength(30);
    expect(days[0]).toEqual({ day: "2026-11-24", count: 0 });
    expect(days[29]).toEqual({ day: "2026-12-23", count: 0 });
  });

  it("counts every rating and every feedback on a quote", () => {
    const reviews = [review("a", now), review("a", later(now, MIN)), review("b", daysAgo(29))];
    expect(historyOf([...reviews, review("c", daysAgo(30))], [quote(now)])).toEqual([
      { day: "2026-11-24", count: 1 },
      { day: "2026-12-23", count: 3 },
    ]);
  });

  it("STAT-3: starts a day at 4:00", () => {
    expect(
      historyOf([review("a", at("2026-12-20T02:59:59Z")), review("b", at("2026-12-20T03:00:00Z"))]),
    ).toEqual([
      { day: "2026-12-19", count: 1 },
      { day: "2026-12-20", count: 1 },
    ]);
  });

  it("STAT-3: keeps an event on the day it had where it was made", () => {
    // 21:00 on the 19th in New York, 03:00 on the 20th in Berlin.
    const evening = review("a", at("2026-12-20T02:00:00Z"), good, -300);
    // 08:00 on the 20th in Auckland, 20:00 on the 19th in Berlin.
    const morning = review("b", at("2026-12-19T19:00:00Z"), good, 780);
    const expected = [
      { day: "2026-12-19", count: 1 },
      { day: "2026-12-20", count: 1 },
    ];
    for (const timeZone of [TZ, "America/New_York", "Pacific/Auckland"]) {
      expect(historyOf([evening, morning], [], timeZone)).toEqual(expected);
    }
  });
});

describe("STAT-15: a start over doesn't change past days", () => {
  it("counts the same recalls and the same history, and no recall for the first rating after it", () => {
    const reviews = [
      review("a", daysAgo(9)),
      review("a", daysAgo(6), again),
      review("b", daysAgo(6)),
      review("b", daysAgo(2)),
    ];
    const resets = ["a", "b"].map((skill) => reset(skill, later(now, -2 * MIN)));
    const before = { recalls: recallsOf(reviews), history: historyOf(reviews) };
    expect(before.recalls).toEqual({ total: 2, remembered: 1 });
    expect({ recalls: recallsOf(reviews, resets), history: historyOf(reviews) }).toEqual(before);
    // Learned again today: a card in the history, but nothing it could remember.
    const today = [...reviews, review("a", later(now, -MIN))];
    expect(recallsOf(today, resets)).toEqual(before.recalls);
    expect(historyOf(today)).toHaveLength(before.history.length + 1);
  });
});

describe("STAT-8: the forecast", () => {
  it("puts cards on their learning day around a clock change", () => {
    const before = at("2026-10-20T10:00:00Z");
    const card = rated("f/a/recall", at("2026-01-01T09:00:00Z"), [4]);
    const cards = Array.from({ length: 24 * 18 }, (_, hour) => ({
      ...card,
      dueAt: later(before, hour * 60 * MIN),
    }));
    for (const { day, count } of forecast({ cards, now: before, timeZone: TZ })) {
      expect(count).toBe(cards.filter(({ dueAt }) => learningDay(dueAt, TZ) === day).length);
    }
  });

  const due = (dueAt: Date, scheduleStatus: "review" | "learning" | "new" = "review") => ({
    ...rated("f/a/recall", daysAgo(60), [easy]),
    dueAt,
    scheduleStatus,
  });
  const forecastOf = (...cards: ReturnType<typeof due>[]) => forecast({ cards, now, timeZone: TZ });

  it("gives the 14 days after today, tomorrow first", () => {
    const days = forecastOf();
    expect(days).toHaveLength(14);
    expect(days[0]).toEqual({ day: "2026-12-24", count: 0 });
    expect(days[13]).toEqual({ day: "2027-01-06", count: 0 });
  });

  it("counts each card on its due day, without overdue ones, today's and those after 14 days", () => {
    const days = forecastOf(
      due(daysAgo(3)),
      due(later(now, 60 * MIN)),
      due(later(now, DAY)),
      due(later(now, DAY)),
      due(later(now, 14 * DAY)),
      due(later(now, 15 * DAY)),
    );
    expect(days.filter((entry) => entry.count > 0)).toEqual([
      { day: "2026-12-24", count: 2 },
      { day: "2027-01-06", count: 1 },
    ]);
  });

  it("puts a card due before 4:00 on the day before", () => {
    // 3:59 and 4:00 in Berlin on the 25th.
    const days = forecastOf(due(at("2026-12-25T02:59:00Z")), due(at("2026-12-25T03:00:00Z")));
    expect(days.slice(0, 2).map((entry) => entry.count)).toEqual([1, 1]);
  });

  it("counts learning cards, but no card that was never rated", () => {
    const tomorrow = later(now, DAY);
    expect(forecastOf(due(tomorrow, "learning"), due(tomorrow, "new"))[0]?.count).toBe(1);
  });

  it("SCH-26: leaves marked cards out", () => {
    const cards = [due(later(now, DAY)), { ...due(later(now, DAY)), cardId: "marked" }];
    const days = forecast({ cards, marked: new Set(["marked"]), now, timeZone: TZ });
    expect(days[0]?.count).toBe(1);
  });
});

describe("STAT-10: known, learning and not started", () => {
  const statesOf = (card: ReturnType<typeof rated>) =>
    itemStates([[card.cardId]], new Map([[card.cardId, card]]));
  const known = { known: 1, learning: 0, notStarted: 0 };
  const learning = { known: 0, learning: 1, notStarted: 0 };

  it("draws the line at 21 days between two reviews", () => {
    const card = rated("a", daysAgo(100), [easy]);
    expect(statesOf({ ...card, scheduledDays: 21 })).toEqual(known);
    expect(statesOf({ ...card, scheduledDays: 20 })).toEqual(learning);
  });

  it("follows real ratings: first steps are learning, long intervals known, forgetting undoes it", () => {
    expect(statesOf(rated("a", daysAgo(1), [good]))).toEqual(learning);
    // Easy at first sight skips the steps and comes back after weeks.
    expect(statesOf(rated("a", daysAgo(1), [easy]))).toEqual(known);
    expect(statesOf(rated("a", daysAgo(400), [easy, good, again]))).toEqual(learning);
  });

  it("counts the source's items only, those without a card as not started", () => {
    const card = rated("a", daysAgo(1), [easy]);
    const cards = new Map([
      ["a", card],
      ["gone", { ...card, cardId: "gone" }],
    ]);
    const items = [["a"], ["b"], ["c"]];
    expect(itemStates(items, cards)).toEqual({ known: 1, learning: 0, notStarted: 2 });
  });

  it("counts a word once: known both ways, learning as soon as one way was rated", () => {
    const word = ["w/understand", "w/produce"] as const;
    const long = (skillId: string) => rated(skillId, daysAgo(1), [easy]);
    const short = (skillId: string) => rated(skillId, daysAgo(1), [good]);
    const states = (...cards: ReturnType<typeof rated>[]) =>
      itemStates([word], new Map(cards.map((card) => [card.cardId, card])));
    expect(states()).toEqual({ known: 0, learning: 0, notStarted: 1 });
    expect(states(long(word[0]))).toEqual(learning);
    expect(states(long(word[0]), short(word[1]))).toEqual(learning);
    expect(states(long(word[0]), long(word[1]))).toEqual(known);
  });

  it("SCH-26: counts a marked item as known, with any card or without one, and a word once", () => {
    const cards = new Map([["forgotten", rated("forgotten", daysAgo(1), [again])]]);
    const items = [["new"], ["forgotten"], ["w/understand", "w/produce"], ["other"]];
    expect(itemStates(items, cards, new Set(["new", "forgotten", ...(items[2] ?? [])]))).toEqual({
      known: 3,
      learning: 0,
      notStarted: 1,
    });
  });

  it("VOC-32: counts a word marked in one direction only by the other one", () => {
    const word = ["w/understand", "w/produce"];
    const marked = new Set(["w/understand"]);
    const other = (rating: Rating) =>
      new Map([["w/produce", rated("w/produce", daysAgo(1), [rating])]]);
    expect(itemStates([word], new Map(), marked)).toEqual(learning);
    expect(itemStates([word], other(good), marked)).toEqual(learning);
    expect(itemStates([word], other(easy), marked)).toEqual(known);
  });
});

describe("STAT-12: quotes", () => {
  it("counts the last 30 days' feedback, and More often and Less often among it", () => {
    const feedback = [
      quote(now, "more"),
      quote(daysAgo(2), "more"),
      quote(daysAgo(2), "less"),
      quote(daysAgo(29), "fine"),
      quote(daysAgo(30), "less"),
    ];
    expect(quoteCounts({ feedback, now, timeZone: TZ })).toEqual({
      cameBack: 4,
      more: 2,
      less: 1,
    });
  });
});
