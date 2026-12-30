// What a session shows next (SCH-9 to SCH-12, SCH-17). Immutable: every step
// returns a new session, so the app can keep it in state.
import { availableAt, dueCheck } from "./days.ts";
import { type Card, isLearning } from "./scheduler.ts";

/** A learning card due within this long is shown when nothing else is left (SCH-11). */
export const LEARN_AHEAD_MS = 20 * 60_000;

/** Cards per session unless the user changed the setting (SCH-9). */
export const SESSION_SIZE = 20;

/** Two review cards, then one new item (SCH-10). */
const REVIEWS_PER_NEW = 2;

/** After this many review cards and new items, one of today's quotes (SCH-10). */
const CARDS_PER_QUOTE = 4;

export interface Session {
  readonly timeZone: string;
  /** How many cards the session shows at most (SCH-9). */
  readonly size: number;
  /** Review cards due when the session started, most overdue first. */
  readonly reviews: readonly string[];
  /** Today's new items still to come, in order. */
  readonly newItems: readonly string[];
  /** Today's quotes still to come, in order (RES-7). */
  readonly quotes: readonly string[];
  /** Cards in learning or relearning, by skill ID. */
  readonly learning: ReadonlyMap<string, Card>;
  /** Review cards shown since the last new item. */
  readonly reviewsSinceNew: number;
  /** Review cards and new items shown since the last quote. */
  readonly cardsSinceQuote: number;
  /** Cards shown so far, quotes and learning cards that came back included (SCH-17). */
  readonly shown: number;
}

export type Pick = { skillId: string; kind: "learning" | "review" | "new" | "quote" };

/**
 * A session of at most `size` cards, from every due card, today's new items
 * and today's quotes (SCH-9).
 */
export function startSession(input: {
  cards: readonly Card[];
  newItems: readonly string[];
  quotes?: readonly string[];
  size: number;
  now: Date;
  timeZone: string;
}): Session {
  const { cards, newItems, quotes = [], size, now, timeZone } = input;
  const isDue = dueCheck(now, timeZone);
  const reviews = cards
    .filter((card) => !isLearning(card) && isDue(card))
    .sort((a, b) => a.dueAt.getTime() - b.dueAt.getTime())
    .map((card) => card.cardId);
  const learning = new Map(cards.filter(isLearning).map((card) => [card.cardId, card] as const));
  return {
    timeZone,
    size,
    reviews,
    newItems: [...newItems],
    quotes: [...quotes],
    learning,
    reviewsSinceNew: 0,
    cardsSinceQuote: 0,
    shown: 0,
  };
}

function soonestLearning(session: Session): Card | undefined {
  let soonest: Card | undefined;
  for (const card of session.learning.values()) {
    if (!soonest || card.dueAt < soonest.dueAt) soonest = card;
  }
  return soonest;
}

/** Whether the session has shown as many cards as its size (SCH-9, SCH-17). */
export function reachedSize(session: Session): boolean {
  return session.shown >= session.size;
}

/**
 * The card to show next, or undefined when the session is done (SCH-9 to
 * SCH-11): due learning cards first; then two review cards and one new item
 * in turn, with a quote after every four of them; then the quotes left; then
 * a learning card due within 20 minutes.
 */
export function nextCard(session: Session, now: Date): Pick | undefined {
  if (reachedSize(session)) return;
  const soonest = soonestLearning(session);
  if (soonest && availableAt(soonest, session.timeZone) <= now) {
    return { skillId: soonest.cardId, kind: "learning" };
  }
  const [quote] = session.quotes;
  if (quote && session.cardsSinceQuote >= CARDS_PER_QUOTE) return { skillId: quote, kind: "quote" };
  const [review] = session.reviews;
  const [fresh] = session.newItems;
  if (review && (!fresh || session.reviewsSinceNew < REVIEWS_PER_NEW)) {
    return { skillId: review, kind: "review" };
  }
  if (fresh) return { skillId: fresh, kind: "new" };
  if (quote) return { skillId: quote, kind: "quote" };
  if (soonest && soonest.dueAt.getTime() - now.getTime() <= LEARN_AHEAD_MS) {
    return { skillId: soonest.cardId, kind: "learning" };
  }
  return;
}

/** The session after a quote was shown and got its feedback (SCH-10, SCH-17, RES-7). */
export function recordQuote(session: Session, pick: Pick): Session {
  return {
    ...session,
    quotes: session.quotes.filter((id) => id !== pick.skillId),
    cardsSinceQuote: 0,
    shown: session.shown + 1,
  };
}

/** Replaces new items with the new daily plan and drops marked cards without counting them (SCH-27). */
export function replanSession(
  session: Session,
  newItems: readonly string[],
  marked: ReadonlySet<string>,
): Session {
  let remaining: Map<string, Card> | undefined;
  for (const id of session.learning.keys()) {
    if (!marked.has(id)) continue;
    remaining ??= new Map(session.learning);
    remaining.delete(id);
  }
  return {
    ...session,
    newItems,
    reviews: session.reviews.filter((id) => !marked.has(id)),
    learning: remaining ?? session.learning,
  };
}

/** The session after a card was rated: `card` is its state after the rating. */
export function recordRating(session: Session, pick: Pick, card: Card): Session {
  const learning = new Map(session.learning);
  if (isLearning(card)) learning.set(pick.skillId, card);
  else learning.delete(pick.skillId);
  return {
    ...session,
    reviews: session.reviews.filter((id) => id !== pick.skillId),
    newItems: session.newItems.filter((id) => id !== pick.skillId),
    learning,
    reviewsSinceNew:
      pick.kind === "review"
        ? session.reviewsSinceNew + 1
        : pick.kind === "new"
          ? 0
          : session.reviewsSinceNew,
    cardsSinceQuote:
      pick.kind === "review" || pick.kind === "new"
        ? session.cardsSinceQuote + 1
        : session.cardsSinceQuote,
    shown: session.shown + 1,
  };
}

/**
 * How many cards are left (SCH-12): due, new, quotes and learning cards
 * within 20 minutes, but no more than the session still shows.
 */
export function cardsLeft(session: Session, now: Date): number {
  return Math.min(readyCards(session, now), Math.max(0, session.size - session.shown));
}

/** What could be shown now under SCH-10 and SCH-11, without applying the round size. */
export function readyCards(session: Session, now: Date): number {
  let learning = 0;
  for (const card of session.learning.values()) {
    if (card.dueAt.getTime() - now.getTime() <= LEARN_AHEAD_MS) learning++;
  }
  return session.reviews.length + session.newItems.length + session.quotes.length + learning;
}

/**
 * What is left for today after the session (SCH-13): due cards, new items,
 * quotes and cards still in learning, whatever the session's size.
 */
export function leftToday(session: Session): number {
  return (
    session.reviews.length + session.newItems.length + session.quotes.length + session.learning.size
  );
}

/** When the next card is due, over all rated cards; undefined without any (SCH-8, SCH-13). */
export function nextDueAt(cards: readonly Card[], timeZone: string): Date | undefined {
  // Of the learning cards and of the review cards, the one due first is also
  // the first one available.
  let learning: Card | undefined;
  let review: Card | undefined;
  for (const card of cards) {
    if (card.scheduleStatus === "new") continue;
    if (isLearning(card)) {
      if (!learning || card.dueAt < learning.dueAt) learning = card;
    } else if (!review || card.dueAt < review.dueAt) review = card;
  }
  const times = [learning, review].flatMap((card) => (card ? [availableAt(card, timeZone)] : []));
  return times.sort((a, b) => a.getTime() - b.getTime())[0];
}

/** How many rated cards are due now, for Your cards in Today (SCH-8). */
export function dueCount(cards: readonly Card[], now: Date, timeZone: string): number {
  return cards.filter(dueCheck(now, timeZone)).length;
}
