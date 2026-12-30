// What Your cards counts in Today (SCH-8), and when the next review comes,
// as shown in Today and on the session's done screen (SCH-13).
import { addDays, dayStart, dueCheck, learningDay } from "./days.ts";
import type { ResetEvent, ReviewEvent } from "./events.ts";
import { type Interval, interval } from "./intervals.ts";
import { NEW_ITEMS_PER_DAY, type NewItem, planDay } from "./new-items.ts";
import type { Card } from "./scheduler.ts";
import { nextDueAt } from "./session.ts";

const DAY = 24 * 60 * 60_000;

export interface Today {
  /** Rated cards due now. */
  due: number;
  /** New items left for today (SCH-7). */
  newToday: number;
  /** Today's quotes left (RES-7). */
  quotes: number;
  /** The due cards and today's new items behind the counts, by skill. */
  skills: string[];
  /** With nothing left today: when there is something to learn again; undefined without anything. */
  nextAt?: Date;
}

/**
 * The counts in Your cards (SCH-8). `newItems` are the items not rated yet,
 * `events` the review log, `quotesLeft` today's quotes left (RES-7) of the
 * user's `quoteCount` quotes. With nothing left today, `nextAt` is the
 * earliest due card, or the next learning day's start when new items, quotes
 * or the held back direction of a word (VOC-3) will come then.
 */
export function today(input: {
  cards: readonly Card[];
  newItems: readonly NewItem[];
  events: readonly ReviewEvent[];
  /** Reset events (UPD-11): a skill rated again after one counts as introduced again. */
  resets?: readonly ResetEvent[];
  marked?: ReadonlySet<string>;
  now: Date;
  timeZone: string;
  /** New items per day (SCH-7). */
  newPerDay?: number;
  quotesLeft?: number;
  quoteCount?: number;
}): Today {
  const { cards, newItems, marked, now, timeZone } = input;
  const { newPerDay = NEW_ITEMS_PER_DAY, quotesLeft: quotes = 0, quoteCount = 0 } = input;
  const plan = planDay(input);
  const dueCards = plan.cards.filter(dueCheck(now, timeZone)).map((card) => card.cardId);
  const due = dueCards.length;
  const newToday = plan.newItems.length;
  const skills = [...dueCards, ...plan.newItems];
  if (due + newToday + quotes > 0) return { due, newToday, quotes, skills };
  const tomorrow = dayStart(addDays(learningDay(now, timeZone), 1), timeZone);
  const candidates = [nextDueAt(plan.cards, timeZone)];
  if (plan.cards.length < cards.length) {
    const ready = new Set(plan.cards);
    const held = nextDueAt(
      cards.filter((card) => !ready.has(card) && !marked?.has(card.cardId)),
      timeZone,
    );
    if (held) candidates.push(new Date(Math.max(held.getTime(), tomorrow.getTime())));
  }
  if (quoteCount > 0 || (newPerDay > 0 && newItems.some(({ skillId }) => !marked?.has(skillId)))) {
    candidates.push(tomorrow);
  }
  const nextAt = candidates
    .filter((at): at is Date => at !== undefined)
    .sort((a, b) => a.getTime() - b.getTime())[0];
  return nextAt ? { due, newToday, quotes, skills, nextAt } : { due, newToday, quotes, skills };
}

/** When the next review comes, in the words of SCH-13: later today, tomorrow, or in some days. */
export type NextReview =
  { when: "today"; in: Interval } | { when: "tomorrow" } | { when: "later"; days: number };

/** Counts in learning days (SCH-4): a card due at 5:00 tomorrow is "tomorrow", even 22 hours away. */
export function nextReview(at: Date, now: Date, timeZone: string): NextReview {
  const days = Math.round(
    (Date.parse(learningDay(at, timeZone)) - Date.parse(learningDay(now, timeZone))) / DAY,
  );
  if (days <= 0) return { when: "today", in: interval(at.getTime() - now.getTime()) };
  if (days === 1) return { when: "tomorrow" };
  return { when: "later", days };
}
