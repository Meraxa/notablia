import { describe, expect, it } from "vitest";
import {
  type Card,
  cardsLeft,
  dueCount,
  nextCard,
  nextDueAt,
  type Pick,
  RATINGS,
  type Rating,
  recordRating,
  type Session,
  startSession,
} from "../src/index.ts";
import { at, DAY, later, MIN, rated, scheduler, TZ } from "./helpers.ts";

const now = at("2026-12-06T10:00:00Z");

/** Review cards due today, most overdue first by their number. */
function reviewCards(count: number): Card[] {
  return Array.from({ length: count }, (_, i) => {
    const card = rated(`r/${i}/recall`, at("2026-11-01T10:00:00Z"), [RATINGS.easy]);
    return { ...card, dueAt: later(now, -(count - i) * DAY) };
  });
}

/** Shows and rates cards until the session is done, moving the clock as needed. */
function run(session: Session, start: Date, rate: (pick: Pick) => Rating) {
  const cards = new Map<string, Card>();
  const shown: Pick[] = [];
  let clock = start;
  for (let pick = nextCard(session, clock); pick; pick = nextCard(session, clock)) {
    shown.push(pick);
    const before =
      session.learning.get(pick.skillId) ??
      cards.get(pick.skillId) ??
      scheduler.newCard(pick.skillId, clock);
    // A learning card shown early is rated when it is shown.
    const card = scheduler.rate(before, rate(pick), clock);
    cards.set(pick.skillId, card);
    session = recordRating(session, pick, card);
    clock = later(clock, 15_000);
  }
  return { shown, session, clock, cards };
}

describe("SCH-9: a session holds every due card and today's new items", () => {
  it("takes due review cards, and leaves cards that aren't due", () => {
    const notYet = {
      ...rated("r/later/recall", at("2026-11-01T10:00:00Z"), [RATINGS.easy]),
      dueAt: later(now, 3 * DAY),
    };
    const session = startSession({
      cards: [...reviewCards(2), notYet],
      newItems: ["n/0"],
      now,
      timeZone: TZ,
    });
    expect(session.reviews).toEqual(["r/0/recall", "r/1/recall"]);
    expect(session.newItems).toEqual(["n/0"]);
  });
});

describe("SCH-10: the order of a session", () => {
  it("alternates two review cards and one new item while both are left", () => {
    const session = startSession({
      cards: reviewCards(5),
      newItems: ["n/0", "n/1", "n/2", "n/3"],
      now,
      timeZone: TZ,
    });
    // Easy takes every card out of the session at once.
    const { shown } = run(session, now, () => RATINGS.easy);
    expect(shown.map((p) => p.kind)).toEqual([
      "review",
      "review",
      "new",
      "review",
      "review",
      "new",
      "review",
      "new",
      "new",
    ]);
    expect(shown.filter((p) => p.kind === "review").map((p) => p.skillId)).toEqual([
      "r/0/recall",
      "r/1/recall",
      "r/2/recall",
      "r/3/recall",
      "r/4/recall",
    ]);
  });

  it("shows a learning card first as soon as it is due", () => {
    let session = startSession({ cards: reviewCards(3), newItems: ["n/0"], now, timeZone: TZ });
    const first = nextCard(session, now);
    if (!first) throw new Error("the session has cards");
    const learning = scheduler.rate(
      scheduler.rate(scheduler.newCard(first.skillId, now), RATINGS.easy, now),
      RATINGS.again,
      now,
    );
    session = recordRating(session, first, learning);
    expect(nextCard(session, now)?.kind).toBe("review");
    expect(nextCard(session, learning.dueAt)).toEqual({ skillId: first.skillId, kind: "learning" });
  });
});

describe("SCH-11: the end of a session", () => {
  it("shows learning cards early when nothing else is left, and ends once all are learned", () => {
    const session = startSession({ cards: [], newItems: ["n/0", "n/1"], now, timeZone: TZ });
    const { shown, session: done } = run(session, now, () => RATINGS.good);
    // Each new item: Good at step 1, Good at step 2 (shown up to 10 min early).
    expect(shown.map((p) => p.skillId)).toEqual(["n/0", "n/1", "n/0", "n/1"]);
    expect(done.rated).toBe(4);
    expect(done.learning.size).toBe(0);
  });

  it("ends when the next learning card is more than 20 minutes away", () => {
    const learning = {
      ...rated("l/0/recall", now, [RATINGS.again]),
      dueAt: later(now, 21 * MIN),
    };
    const session = startSession({ cards: [learning], newItems: [], now, timeZone: TZ });
    expect(nextCard(session, now)).toBeUndefined();
    expect(nextCard(session, later(now, MIN))).toEqual({ skillId: "l/0/recall", kind: "learning" });
  });
});

describe("SCH-12: cards left", () => {
  it("counts due cards, new items still to come and learning cards within 20 minutes", () => {
    const soon = { ...rated("l/0/recall", now, [RATINGS.again]), dueAt: later(now, 5 * MIN) };
    const far = { ...rated("l/1/recall", now, [RATINGS.again]), dueAt: later(now, 30 * MIN) };
    const session = startSession({
      cards: [...reviewCards(2), soon, far],
      newItems: ["n/0", "n/1", "n/2"],
      now,
      timeZone: TZ,
    });
    expect(cardsLeft(session, now)).toBe(6);
    expect(cardsLeft(session, later(now, 10 * MIN))).toBe(7);
  });
});

describe("SCH-8, SCH-13: due counts and the next due time", () => {
  it("counts due cards and finds when the next one is due", () => {
    const cards = [
      ...reviewCards(2),
      { ...rated("l/0/recall", now, [RATINGS.again]), dueAt: later(now, 10 * MIN) },
      scheduler.newCard("n/0/recall", now),
    ];
    expect(dueCount(cards, now, TZ)).toBe(2);
    expect(nextDueAt(cards.slice(2), TZ)).toEqual(later(now, 10 * MIN));
    expect(nextDueAt([scheduler.newCard("n/0/recall", now)], TZ)).toBeUndefined();
  });
});
