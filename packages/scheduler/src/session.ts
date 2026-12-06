// What a session shows next (SCH-9 to SCH-12). Immutable: every step returns
// a new session, so the app can keep it in state.
import { availableAt, isDue } from "./days.ts";
import { type Card, isLearning } from "./scheduler.ts";

/** A learning card due within this long is shown when nothing else is left (SCH-11). */
export const LEARN_AHEAD_MS = 20 * 60_000;

/** Two review cards, then one new item (SCH-10). */
const REVIEWS_PER_NEW = 2;

export interface Session {
  readonly timeZone: string;
  /** Review cards due when the session started, most overdue first. */
  readonly reviews: readonly string[];
  /** Today's new items still to come, in order. */
  readonly newItems: readonly string[];
  /** Cards in learning or relearning, by skill ID. */
  readonly learning: ReadonlyMap<string, Card>;
  /** Review cards shown since the last new item. */
  readonly reviewsSinceNew: number;
  readonly rated: number;
}

export type Pick = { skillId: string; kind: "learning" | "review" | "new" };

/** A session with every due card and today's new items (SCH-9). */
export function startSession(input: {
  cards: readonly Card[];
  newItems: readonly string[];
  now: Date;
  timeZone: string;
}): Session {
  const { cards, newItems, now, timeZone } = input;
  const reviews = cards
    .filter((card) => !isLearning(card) && isDue(card, now, timeZone))
    .sort((a, b) => a.dueAt.getTime() - b.dueAt.getTime())
    .map((card) => card.cardId);
  const learning = new Map(cards.filter(isLearning).map((card) => [card.cardId, card] as const));
  return { timeZone, reviews, newItems: [...newItems], learning, reviewsSinceNew: 0, rated: 0 };
}

function soonestLearning(session: Session): Card | undefined {
  let soonest: Card | undefined;
  for (const card of session.learning.values()) {
    if (!soonest || card.dueAt < soonest.dueAt) soonest = card;
  }
  return soonest;
}

/** The card to show next, or undefined when the session is done (SCH-10, SCH-11). */
export function nextCard(session: Session, now: Date): Pick | undefined {
  const soonest = soonestLearning(session);
  if (soonest && availableAt(soonest, session.timeZone) <= now) {
    return { skillId: soonest.cardId, kind: "learning" };
  }
  const [review] = session.reviews;
  const [fresh] = session.newItems;
  if (review && (!fresh || session.reviewsSinceNew < REVIEWS_PER_NEW)) {
    return { skillId: review, kind: "review" };
  }
  if (fresh) return { skillId: fresh, kind: "new" };
  if (soonest && soonest.dueAt.getTime() - now.getTime() <= LEARN_AHEAD_MS) {
    return { skillId: soonest.cardId, kind: "learning" };
  }
  return;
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
    rated: session.rated + 1,
  };
}

/** How many cards are left: due, new and learning within 20 minutes (SCH-12). */
export function cardsLeft(session: Session, now: Date): number {
  let learning = 0;
  for (const card of session.learning.values()) {
    if (card.dueAt.getTime() - now.getTime() <= LEARN_AHEAD_MS) learning++;
  }
  return session.reviews.length + session.newItems.length + learning;
}

/** When the next card is due, over all rated cards; undefined without any (SCH-8, SCH-13). */
export function nextDueAt(cards: readonly Card[], timeZone: string): Date | undefined {
  let next: Date | undefined;
  for (const card of cards) {
    if (card.scheduleStatus === "new") continue;
    const at = availableAt(card, timeZone);
    if (!next || at < next) next = at;
  }
  return next;
}

/** How many rated cards are due now, for the start screen (SCH-8). */
export function dueCount(cards: readonly Card[], now: Date, timeZone: string): number {
  return cards.filter((card) => isDue(card, now, timeZone)).length;
}
