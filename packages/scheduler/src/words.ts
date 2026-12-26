// The two directions of a word (VOC-1 to VOC-3) and how each is practised
// (VOC-6). docs/architecture/vocabulary.md
import { addDays, dayStart, learningDay } from "./days.ts";
import { compareMoments, type ReviewEvent } from "./events.ts";
import { randomFor } from "./random.ts";
import type { Card } from "./scheduler.ts";

/** A word's skills (VOC-1): recalling its translation, and recalling the word. */
export type Direction = "understand" | "produce";

const OTHER: Record<string, Direction | undefined> = {
  understand: "produce",
  produce: "understand",
};

/** Whether a skill's name is one of a word's. */
export function isDirection(name: string): name is Direction {
  return OTHER[name] !== undefined;
}

/** The skill of a word's other direction; undefined for a skill that isn't a word's. */
export function otherDirection(skillId: string): string | undefined {
  // An item ID may hold slashes; the skill's name is what follows the last one (KIND-7).
  const cut = skillId.lastIndexOf("/") + 1;
  const other = OTHER[skillId.slice(cut)];
  return other && skillId.slice(0, cut) + other;
}

/** The direction a word is learned in first, half of the words each way (VOC-2). */
export function firstDirection(feedId: string, itemId: string): Direction {
  return randomFor(`${feedId}/${itemId}`) > 0.5 ? "understand" : "produce";
}

/** Whether a skill is the direction its word is learned in first (VOC-2). */
export function isFirstDirection(skillId: string): boolean {
  const [feedId = "", ...rest] = skillId.split("/");
  const name = rest.pop();
  return firstDirection(feedId, rest.join("/")) === name;
}

/**
 * The directions that wait for a later day, because their word's other one
 * comes up on the learning day of `now` (VOC-3): the one rated that day, and
 * the first one if both were; otherwise the one whose card is due, and the
 * more overdue one if both are. `cards` are the user's rated cards.
 */
export function heldBack(input: {
  cards: readonly Card[];
  events: readonly ReviewEvent[];
  now: Date;
  timeZone: string;
}): Set<string> {
  const { cards, events, now, timeZone } = input;
  const day = learningDay(now, timeZone);
  const start = dayStart(day, timeZone);
  const end = dayStart(addDays(day, 1), timeZone);
  const held = new Set<string>();

  const ratedToday = new Map<string, ReviewEvent>();
  for (const event of events) {
    if (event.ratedAt < start || !otherDirection(event.skillId)) continue;
    const first = ratedToday.get(event.skillId);
    if (!first || compareMoments(event.ratedAt, event.id, first.ratedAt, first.id) < 0) {
      ratedToday.set(event.skillId, event);
    }
  }
  for (const [skillId, event] of ratedToday) {
    const other = otherDirection(skillId) as string;
    const theirs = ratedToday.get(other);
    if (!theirs || compareMoments(event.ratedAt, event.id, theirs.ratedAt, theirs.id) < 0) {
      held.add(other);
    }
  }

  // A card is due that day when its due time comes before the day ends: a
  // review card is due from the day's start (SCH-5).
  const due = new Map<string, Card>();
  for (const card of cards) {
    if (card.dueAt < end && otherDirection(card.cardId)) due.set(card.cardId, card);
  }
  for (const [skillId, card] of due) {
    const other = otherDirection(skillId) as string;
    if (ratedToday.has(skillId) || ratedToday.has(other)) continue;
    const theirs = due.get(other);
    if (!theirs || compareMoments(card.dueAt, skillId, theirs.dueAt, other) < 0) held.add(other);
  }
  return held;
}

/**
 * The way a direction is practised this time (VOC-6): the first of `ways`,
 * the flip card, while it has no `ratings` since it was last new; then one of
 * them at random, the same on every device and after the app was closed. A
 * drawn way that is among the `unusable` ones, which the first way never is,
 * is drawn again from the others.
 */
export function wayToPractise<Way>(
  skillId: string,
  ratings: number,
  ways: readonly [Way, ...Way[]],
  unusable: ReadonlySet<Way> = new Set(),
): Way {
  if (ratings === 0) return ways[0];
  let left: readonly Way[] = ways;
  let seed = `${skillId}\n${ratings}`;
  while (left.length > 1) {
    const drawn = left[Math.ceil(randomFor(seed) * left.length) - 1] ?? ways[0];
    if (!unusable.has(drawn)) return drawn;
    left = left.filter((way) => way !== drawn);
    // A number of its own: the first one would always lead to the same other way.
    seed += "\nagain";
  }
  return ways[0];
}
