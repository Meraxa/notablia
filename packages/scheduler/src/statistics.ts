// The Progress section's numbers (STAT-3 to STAT-12), counted from the events
// and cards on the device. docs/architecture/statistics.md
import { addDays, DAY_START_HOUR, dayStart, learningDay } from "./days.ts";
import { compareMoments, type ResetEvent, type ReviewEvent } from "./events.ts";
import type { ResurfaceEvent } from "./resurface.ts";
import { type Card, isLearning, RATINGS } from "./scheduler.ts";

/** Remembered, History and Quotes cover today and the days before it, this many in all (STAT-3). */
export const HISTORY_DAYS = 30;
/** The forecast covers this many days after today (STAT-8). */
export const FORECAST_DAYS = 14;
/** With fewer recalls, the share remembered isn't shown (STAT-6). */
export const MIN_RECALLS = 20;
/** From this many days between two reviews, an item is known (STAT-10). */
export const KNOWN_DAYS = 21;

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

/** A learning day, YYYY-MM-DD, with what was counted on it. */
export interface DayCount {
  day: string;
  count: number;
}

/**
 * The learning day an event belongs to (STAT-3), by the offset it was made
 * with (DEV-13), as days since 1970: a log is counted without a string per
 * event.
 */
function dayNumber(at: Date, utcOffset: number): number {
  return Math.floor((at.getTime() + utcOffset * MINUTE - DAY_START_HOUR * HOUR) / DAY);
}

/** The last 30 learning days (STAT-3), as the numbers `dayNumber` gives. */
function lastDays(now: Date, timeZone: string): { first: number; last: number } {
  const last = Date.parse(learningDay(now, timeZone)) / DAY;
  return { first: last - HISTORY_DAYS + 1, last };
}

/** How many cards came back on a later day, and how many of them were remembered (STAT-5). */
export interface Recalls {
  total: number;
  remembered: number;
}

/**
 * The last 30 days' recalls (STAT-5): a skill's first rating on a learning
 * day, when it was already rated on an earlier one since its last reset.
 * `reviews` is the whole log: a recall can follow a rating from long before.
 */
export function recalls(input: {
  reviews: readonly ReviewEvent[];
  resets: readonly ResetEvent[];
  now: Date;
  timeZone: string;
}): Recalls {
  const { first, last } = lastDays(input.now, input.timeZone);
  // Each skill's ratings and resets, so that they can be put in order (SYNC-6).
  const moments = new Map<string, { at: Date; id: string; review?: ReviewEvent }[]>();
  const add = (skillId: string, moment: { at: Date; id: string; review?: ReviewEvent }) => {
    const own = moments.get(skillId);
    if (own) own.push(moment);
    else moments.set(skillId, [moment]);
  };
  for (const review of input.reviews)
    add(review.skillId, { at: review.ratedAt, id: review.id, review });
  for (const reset of input.resets) add(reset.skillId, { at: reset.resetAt, id: reset.id });

  const result: Recalls = { total: 0, remembered: 0 };
  for (const own of moments.values()) {
    own.sort((a, b) => compareMoments(a.at, a.id, b.at, b.id));
    // The latest learning day the skill was rated on since its last reset.
    let ratedOn: number | undefined;
    for (const { review } of own) {
      if (!review) {
        ratedOn = undefined;
        continue;
      }
      const day = dayNumber(review.ratedAt, review.utcOffset);
      if (ratedOn !== undefined && day > ratedOn && day >= first && day <= last) {
        result.total++;
        if (review.rating !== RATINGS.again) result.remembered++;
      }
      ratedOn = Math.max(ratedOn ?? day, day);
    }
  }
  return result;
}

/** The cards of each of the last 30 days, ratings and feedback on quotes, oldest day first (STAT-7). */
export function history(input: {
  reviews: readonly ReviewEvent[];
  feedback: readonly ResurfaceEvent[];
  now: Date;
  timeZone: string;
}): DayCount[] {
  const { first } = lastDays(input.now, input.timeZone);
  const counts = new Array<number>(HISTORY_DAYS).fill(0);
  const count = (at: Date, utcOffset: number) => {
    const index = dayNumber(at, utcOffset) - first;
    if (index >= 0 && index < HISTORY_DAYS) counts[index] = (counts[index] ?? 0) + 1;
  };
  for (const { ratedAt, utcOffset } of input.reviews) count(ratedAt, utcOffset);
  for (const { givenAt, utcOffset } of input.feedback) count(givenAt, utcOffset);
  const start = addDays(learningDay(input.now, input.timeZone), 1 - HISTORY_DAYS);
  return counts.map((n, index) => ({ day: addDays(start, index), count: n }));
}

/**
 * How many cards come due on each of the 14 learning days after today, each
 * once, tomorrow first (STAT-8). `cards` are those of items in the user's
 * sources that aren't paused, as for `today`.
 */
export function forecast(input: {
  cards: readonly Card[];
  marked?: ReadonlySet<string>;
  now: Date;
  timeZone: string;
}): DayCount[] {
  const { cards, marked, now, timeZone } = input;
  const tomorrow = addDays(learningDay(now, timeZone), 1);
  const days = Array.from({ length: FORECAST_DAYS }, (_, index) => ({
    day: addDays(tomorrow, index),
    count: 0,
  }));
  // When each day starts, and the last one ends: comparing times is much
  // faster than asking for thousands of cards' learning days (DEV-16).
  const starts = Array.from({ length: FORECAST_DAYS + 1 }, (_, index) =>
    dayStart(addDays(tomorrow, index), timeZone).getTime(),
  );
  for (const card of cards) {
    if (card.scheduleStatus === "new" || marked?.has(card.cardId)) continue;
    const entry = days[starts.findLastIndex((start) => card.dueAt.getTime() >= start)];
    if (entry) entry.count++;
  }
  return days;
}

/** How far the user is with a source's memorize items (STAT-10). */
export interface ItemStates {
  known: number;
  learning: number;
  notStarted: number;
}

export type ItemState = keyof ItemStates;

/**
 * The state of a memorize item, given by its skills (STAT-10): known when every
 * skill is marked or has a card in review with at least 21 days from the last
 * review to the next, learning with any other rated card, not started without
 * one. A word with two skills counts once.
 */
export function itemState(
  skillIds: readonly string[],
  cards: ReadonlyMap<string, Card>,
  marked?: ReadonlySet<string>,
): ItemState {
  let started = 0;
  let known = 0;
  for (const skillId of skillIds) {
    if (marked?.has(skillId)) {
      started++;
      known++;
      continue;
    }
    const card = cards.get(skillId);
    if (!card || card.scheduleStatus === "new") continue;
    started++;
    if (!isLearning(card) && card.scheduledDays >= KNOWN_DAYS) known++;
  }
  if (started === 0) return "notStarted";
  return known === skillIds.length ? "known" : "learning";
}

/** Counts a source's memorize items by state (STAT-10). */
export function itemStates(
  items: readonly (readonly string[])[],
  cards: ReadonlyMap<string, Card>,
  marked?: ReadonlySet<string>,
): ItemStates {
  const states: ItemStates = { known: 0, learning: 0, notStarted: 0 };
  for (const skillIds of items) states[itemState(skillIds, cards, marked)]++;
  return states;
}

/** The quotes that came back in the last 30 days (STAT-12). */
export interface QuoteCounts {
  cameBack: number;
  more: number;
  less: number;
}

/** Counts the last 30 days' feedback on quotes (STAT-12). */
export function quoteCounts(input: {
  feedback: readonly ResurfaceEvent[];
  now: Date;
  timeZone: string;
}): QuoteCounts {
  const { first, last } = lastDays(input.now, input.timeZone);
  const counts: QuoteCounts = { cameBack: 0, more: 0, less: 0 };
  for (const { givenAt, utcOffset, feedback } of input.feedback) {
    const day = dayNumber(givenAt, utcOffset);
    if (day < first || day > last) continue;
    counts.cameBack++;
    if (feedback !== "fine") counts[feedback]++;
  }
  return counts;
}
