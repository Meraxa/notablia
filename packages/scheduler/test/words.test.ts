import { describe, expect, it } from "vitest";
import {
  type Card,
  type Direction,
  firstDirection,
  heldBack,
  type NewItem,
  otherDirection,
  planDay,
  RATINGS,
  type Rating,
  type ResetEvent,
  type ReviewEvent,
  rateAndRecord,
  recordReset,
  today,
  wayToPractise,
} from "../src/index.ts";
import { at, DAY, later, MIN, scheduler, TZ } from "./helpers.ts";

const FEED = "0b9d5f3e-6f0c-4e7e-9d8a-2f6d1c3b4a5e";
const start = at("2026-12-07T10:00:00Z"); // 11:00 in Berlin, a learning day of its own
const skill = (word: string, direction: Direction) => `${FEED}/${word}/${direction}`;
const first = (word: string) => skill(word, firstDirection(FEED, word));
const second = (word: string) => otherDirection(first(word)) as string;

/** A learner's device: the words of one source, their cards and events. */
class Learner {
  cards = new Map<string, Card>();
  events: ReviewEvent[] = [];
  resets: ResetEvent[] = [];
  words: string[];

  constructor(words: string[]) {
    this.words = words;
  }

  /** Every skill without a card, both directions of each word, as the app gives them. */
  newItems(): NewItem[] {
    return this.words.flatMap((word, position) =>
      [skill(word, "understand"), skill(word, "produce")]
        .filter((skillId) => !this.cards.has(skillId))
        .map((skillId) => ({ skillId, sourceOrder: 0, position })),
    );
  }

  plan(now: Date, newPerDay = 10) {
    const { cards, newItems } = planDay({ ...this.input(now), newPerDay });
    return { cards: cards.map((card) => card.cardId), newItems };
  }

  input(now: Date) {
    return {
      cards: [...this.cards.values()],
      newItems: this.newItems(),
      events: this.events,
      resets: this.resets,
      now,
      timeZone: TZ,
    };
  }

  rate(skillId: string, ratedAt: Date, rating: Rating = RATINGS.easy) {
    const { card, event } = rateAndRecord(scheduler, {
      skillId,
      revision: "sha256:r",
      card: this.cards.get(skillId),
      rating,
      shownAt: ratedAt,
      ratedAt,
      utcOffset: 60,
    });
    this.cards.set(skillId, card);
    this.events.push(event);
  }

  /** Starts a word over (UPD-11): a reset for each direction, and no cards. */
  startOver(word: string, resetAt: Date) {
    for (const direction of ["understand", "produce"] as const) {
      const skillId = skill(word, direction);
      this.resets.push(recordReset({ skillId, revision: "sha256:new", resetAt, utcOffset: 60 }));
      this.cards.delete(skillId);
    }
  }

  /** Sets when a card is due. */
  due(skillId: string, dueAt: Date) {
    const card = this.cards.get(skillId);
    if (!card) throw new Error(`no card for ${skillId}`);
    this.cards.set(skillId, { ...card, dueAt });
  }
}

const words = (count: number) => Array.from({ length: count }, (_, i) => `list/word-${i}`);

describe("VOC-1: a word's two skills", () => {
  it("names each other's skill, whatever the item's ID holds", () => {
    expect(otherDirection("feed/kitchen/board-game/understand")).toBe(
      "feed/kitchen/board-game/produce",
    );
    expect(otherDirection("feed/understand/produce")).toBe("feed/understand/understand");
    expect(otherDirection("feed/understand/recall")).toBeUndefined();
  });
});

describe("VOC-2: which direction comes first", () => {
  it("is drawn for each word, about half of them each way, and never changes", () => {
    const drawn = words(2000).map((word) => firstDirection(FEED, word));
    const understand = drawn.filter((direction) => direction === "understand").length;
    expect(understand).toBeGreaterThan(900);
    expect(understand).toBeLessThan(1100);
    // Pinned: another draw would switch the direction of words not started yet.
    expect(drawn.slice(0, 6)).toEqual([
      "produce",
      "understand",
      "produce",
      "understand",
      "produce",
      "produce",
    ]);
  });

  it("offers only that direction of a word that is new both ways", () => {
    const learner = new Learner(words(4));
    expect(learner.plan(start).newItems).toEqual(words(4).map(first));
  });
});

describe("VOC-3: only one direction of a word a day", () => {
  it("holds the second direction back on the day the first was rated, until 4:00", () => {
    const learner = new Learner(words(1));
    const [word] = learner.words as [string];
    learner.rate(first(word), start);
    expect(learner.plan(later(start, 5 * MIN)).newItems).toEqual([]);
    // 03:59 in Berlin the next morning, then 04:00 (SCH-4).
    expect(learner.plan(at("2026-12-08T02:59:00Z")).newItems).toEqual([]);
    expect(learner.plan(at("2026-12-08T03:00:00Z")).newItems).toEqual([second(word)]);
  });

  it("keeps the direction rated today when the other one is due, and shows that one tomorrow", () => {
    const learner = new Learner(words(1));
    const [word] = learner.words as [string];
    learner.rate(second(word), later(start, -10 * DAY));
    learner.due(second(word), later(start, -DAY));
    learner.rate(first(word), start, RATINGS.good); // comes back in 10 minutes
    expect(learner.plan(later(start, MIN)).cards).toEqual([first(word)]);
    learner.due(first(word), later(start, 5 * DAY));
    expect(learner.plan(later(start, DAY)).cards).toEqual([second(word)]);
  });

  it("takes the more overdue one when both are due", () => {
    const learner = new Learner(words(1));
    const [word] = learner.words as [string];
    learner.rate(first(word), later(start, -20 * DAY));
    learner.rate(second(word), later(start, -10 * DAY));
    learner.due(first(word), later(start, -DAY));
    learner.due(second(word), later(start, -3 * DAY));
    expect(learner.plan(start).cards).toEqual([second(word)]);
    learner.due(first(word), later(start, -4 * DAY));
    expect(learner.plan(start).cards).toEqual([first(word)]);
  });

  it("holds a new direction back while the other one is due that day, also later that day", () => {
    const learner = new Learner(words(1));
    const [word] = learner.words as [string];
    learner.rate(first(word), later(start, -3 * DAY));
    learner.due(first(word), later(start, 3 * 60 * MIN));
    expect(learner.plan(start)).toEqual({ cards: [first(word)], newItems: [] });
    learner.due(first(word), later(start, 2 * DAY));
    expect(learner.plan(start).newItems).toEqual([second(word)]);
  });

  it("keeps the one rated first when two devices rated both offline", () => {
    const learner = new Learner(words(1));
    const [word] = learner.words as [string];
    learner.rate(second(word), start, RATINGS.good);
    learner.rate(first(word), later(start, MIN), RATINGS.good);
    const held = heldBack({ ...learner.input(later(start, 2 * MIN)) });
    expect([...held]).toEqual([first(word)]);
  });

  it("leaves words apart, and every other kind of item alone", () => {
    const learner = new Learner(words(2));
    const [one, two] = learner.words as [string, string];
    const concept = `${FEED}/term/recall`;
    learner.rate(concept, start, RATINGS.good);
    learner.rate(first(one), start);
    const plan = learner.plan(later(start, 20 * MIN));
    expect(plan.cards).toContain(concept);
    expect(plan.newItems).toEqual([first(two)]);
  });

  it("isn't counted on Today, which says when it comes (SCH-8)", () => {
    const learner = new Learner(words(1));
    const [word] = learner.words as [string];
    learner.rate(second(word), later(start, -10 * DAY));
    learner.due(second(word), later(start, -DAY));
    learner.rate(first(word), start);
    expect(today(learner.input(later(start, MIN)))).toEqual({
      due: 0,
      newToday: 0,
      quotes: 0,
      skills: [],
      nextAt: at("2026-12-08T03:00:00Z"),
    });
  });
});

describe("VOC-4: second directions among the new items", () => {
  /** Introduces the day's items with Easy, so no card is due again soon. */
  function learnDay(learner: Learner, day: Date, newPerDay: number) {
    const { newItems } = learner.plan(day, newPerDay);
    newItems.forEach((skillId, i) => {
      learner.rate(skillId, later(day, i * MIN));
    });
    return newItems;
  }

  it("take turns with new words, beginning with a new word, the longest waiting first", () => {
    const learner = new Learner(words(40));
    const [a, b, c, d, e, f, g, h] = learner.words as string[];
    expect(learnDay(learner, start, 4)).toEqual([a, b, c, d].map((w) => first(w as string)));
    expect(learnDay(learner, later(start, DAY), 4)).toEqual([
      first(e as string),
      second(a as string),
      first(f as string),
      second(b as string),
    ]);
    expect(learnDay(learner, later(start, 2 * DAY), 4)).toEqual([
      first(g as string),
      second(c as string),
      first(h as string),
      second(d as string),
    ]);
  });

  it("go on with the turns of the day in a later session", () => {
    const learner = new Learner(words(10));
    const [a, b, c, d] = learner.words as string[];
    learnDay(learner, start, 2);
    const next = later(start, DAY);
    const whole = learner.plan(next, 4).newItems;
    expect(whole).toEqual([c, a, d, b].map((w, i) => (i % 2 ? second : first)(w as string)));
    learner.rate(whole[0] as string, next);
    expect(learner.plan(later(next, MIN), 4).newItems).toEqual(whole.slice(1));
  });

  it("fill the day when no new word is left", () => {
    const learner = new Learner(words(3));
    learnDay(learner, start, 10);
    expect(learner.plan(later(start, DAY)).newItems).toEqual(learner.words.map(second));
  });

  it("introduce every word both ways in the end, each direction once", () => {
    const learner = new Learner(words(15));
    const seen: string[] = [];
    for (let day = 0; day < 6; day++) seen.push(...learnDay(learner, later(start, day * DAY), 6));
    expect(seen).toHaveLength(30);
    expect(new Set(seen).size).toBe(30);
  });

  it("begin anew with a word started over (UPD-11)", () => {
    const learner = new Learner(words(1));
    const [word] = learner.words as [string];
    learner.rate(first(word), later(start, -9 * DAY));
    learner.rate(second(word), later(start, -8 * DAY));
    learner.startOver(word, start);
    expect(learner.plan(later(start, MIN)).newItems).toEqual([first(word)]);
    learner.rate(first(word), later(start, 2 * MIN));
    expect(learner.plan(later(start, 3 * MIN)).newItems).toEqual([]);
    expect(learner.plan(later(start, DAY)).newItems).toEqual([second(word)]);
  });
});

describe("VOC-6: the way to practise", () => {
  const ways = ["flip", "type"] as const;

  it("is a flip card until the direction was rated", () => {
    for (const word of words(50)) {
      expect(wayToPractise(skill(word, "produce"), 0, ways)).toBe("flip");
    }
  });

  it("is drawn afterwards, each way about equally often, and the same every time", () => {
    const drawn = words(500).flatMap((word) =>
      [1, 2, 3, 4].map((ratings) => wayToPractise(skill(word, "produce"), ratings, ways)),
    );
    const typed = drawn.filter((way) => way === "type").length;
    expect(typed).toBeGreaterThan(900);
    expect(typed).toBeLessThan(1100);
    // Pinned: every device draws alike, and a word isn't always practised the same way.
    const [word] = words(1) as [string];
    expect([1, 2, 3, 4, 5, 6].map((n) => wayToPractise(skill(word, "produce"), n, ways))).toEqual([
      "type",
      "type",
      "type",
      "flip",
      "flip",
      "type",
    ]);
  });

  it("stays the flip card when nothing else fits", () => {
    expect(wayToPractise(skill("a", "understand"), 7, ["flip"])).toBe("flip");
  });

  it("is drawn again from the others when the device can't use it, each equally likely", () => {
    const all = ["flip", "type", "speak"] as const;
    const again = { flip: 0, type: 0, speak: 0 };
    for (const word of words(3000)) {
      const id = skill(word, "produce");
      const drawn = wayToPractise(id, 1, all);
      const usable = wayToPractise(id, 1, all, new Set(["speak"] as const));
      if (drawn === "speak") again[usable]++;
      else expect(usable).toBe(drawn);
    }
    expect(again.speak).toBe(0);
    expect(again.flip).toBeGreaterThan(400);
    expect(again.type).toBeGreaterThan(400);
    // With nothing else left, it is the flip card.
    const two = new Set(["type", "speak"] as const);
    expect(words(50).every((w) => wayToPractise(skill(w, "produce"), 1, all, two) === "flip")).toBe(
      true,
    );
  });
});
