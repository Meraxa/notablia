// New items: how many a learning day introduces (SCH-7), and which come next:
// sources take turns (SCH-6), and so do a source's new items and the second
// directions of its words (VOC-4).
import { addDays, dayStart, learningDay } from "./days.ts";
import { compareMoments, isAfter, type ResetEvent, type ReviewEvent } from "./events.ts";
import type { Card } from "./scheduler.ts";
import { nextDueAt, readyCards, type Session, startSession } from "./session.ts";
import { heldBack, isFirstDirection, otherDirection } from "./words.ts";

/** At most this many new items a learning day, over all sources (SCH-7). */
export const NEW_ITEMS_PER_DAY = 10;

/** A skill that was never rated, or not since it was started over (UPD-11). */
export interface NewItem {
  skillId: string;
  /** The source's place in the order sources were added (0 for the first). */
  sourceOrder: number;
  /** The item's place in its feed. */
  position: number;
}

/** The feed a skill belongs to (KIND-7). */
function feedOf(skillId: string): string {
  return skillId.slice(0, skillId.indexOf("/"));
}

function bySkill<T extends { skillId: string }>(all: readonly T[]): Map<string, T[]> {
  const grouped = new Map<string, T[]>();
  for (const one of all) {
    const own = grouped.get(one.skillId);
    if (own) own.push(one);
    else grouped.set(one.skillId, [one]);
  }
  return grouped;
}

/**
 * The ratings that introduced a skill (SCH-7): its first one, and the first
 * one after each time it was started over (UPD-11).
 */
function introductions(
  events: readonly ReviewEvent[],
  resetsOf: ReadonlyMap<string, readonly ResetEvent[]>,
): ReviewEvent[] {
  // The first rating of each stretch between resets, keyed by skill and stretch.
  const first = new Map<string, ReviewEvent>();
  for (const event of events) {
    const stretch = (resetsOf.get(event.skillId) ?? []).filter((reset) =>
      isAfter(event, reset),
    ).length;
    const key = `${stretch} ${event.skillId}`;
    const seen = first.get(key);
    if (!seen || compareMoments(event.ratedAt, event.id, seen.ratedAt, seen.id) < 0) {
      first.set(key, event);
    }
  }
  return [...first.values()];
}

/** The events rated on the learning day of `now` (SCH-4). */
function ratedOn(events: readonly ReviewEvent[], now: Date, timeZone: string): ReviewEvent[] {
  const day = learningDay(now, timeZone);
  const start = dayStart(day, timeZone);
  const end = dayStart(addDays(day, 1), timeZone);
  return events.filter((event) => event.ratedAt >= start && event.ratedAt < end);
}

/**
 * How many skills were introduced on the learning day of `now` (SCH-7): first
 * rated, or first rated again after being started over (UPD-11). A skill
 * started over and rated again on the same day counts twice: it was
 * introduced twice.
 */
export function introducedToday(
  events: readonly ReviewEvent[],
  now: Date,
  timeZone: string,
  resets: readonly ResetEvent[] = [],
  marked?: ReadonlySet<string>,
): number {
  return ratedOn(introductions(events, bySkill(resets)), now, timeZone).filter(
    (event) => !marked?.has(event.skillId),
  ).length;
}

/**
 * The skills whose whole history the plan of a day needs (DEV-17), and
 * nothing else of the review log: those rated that day, which an earlier
 * rating may have introduced, the other direction of their words, and for
 * each new second direction the first one, whose introduction sets its turn
 * (VOC-4). `ratedToday` are the events since the day started.
 */
export function skillsToPlanWith(
  ratedToday: readonly ReviewEvent[],
  newItems: readonly NewItem[],
  marked?: ReadonlySet<string>,
): Set<string> {
  const skills = new Set<string>();
  for (const { skillId } of ratedToday) {
    const other = otherDirection(skillId);
    if (marked?.has(skillId) && (!other || marked.has(other))) continue;
    skills.add(skillId);
    if (other) skills.add(other);
  }
  const isNew = new Set(newItems.map((item) => item.skillId));
  for (const { skillId } of newItems) {
    if (marked?.has(skillId)) continue;
    const other = otherDirection(skillId);
    if (other && !isNew.has(other)) skills.add(other);
  }
  return skills;
}

export interface DayPlan {
  /** The cards that may come up today: all but the directions that wait for a later day (VOC-3). */
  cards: Card[];
  /** The skills still to introduce today, in the order they come (SCH-6, SCH-7, VOC-4). */
  newItems: string[];
}

type DayInput = {
  cards: readonly Card[];
  newItems: readonly NewItem[];
  events: readonly ReviewEvent[];
  resets?: readonly ResetEvent[];
  marked?: ReadonlySet<string>;
  now: Date;
  timeZone: string;
  /** New items per day (SCH-7). */
  newPerDay?: number;
};

/** The mixed plan for Today and Start learning (SCH-6, SCH-7). */
export function planDay(input: DayInput): DayPlan {
  return allocateDay(input);
}

/** An accepted batch, kept only while the user continues this source (SCH-22). */
export type ExtraBatch = { day: string; remaining: number; introduced?: readonly string[] };

export type ExtraRequest =
  { kind: "offer"; count: number } | { kind: "continue"; batch: ExtraBatch };

export type SourceReadiness =
  | { kind: "ready"; count: number }
  | { kind: "extra"; count: number }
  | { kind: "none"; nextAt: Date | undefined };

/**
 * Plan one source (SCH-19 to SCH-23). Cards, new items and drawn quotes are
 * already scoped, but the introduction log covers all sources.
 */
export function planSourceDay(
  input: DayInput & {
    quotes: readonly string[];
    size: number;
    extra?: ExtraRequest;
  },
): {
  cards: Card[];
  session: Session;
  readiness: SourceReadiness;
  batch: ExtraBatch | undefined;
  usingBatch: boolean;
} {
  const { now, timeZone, extra } = input;
  const day = learningDay(now, timeZone);
  const plan = allocateDay(input, 10);
  let session = startSession({ ...input, cards: plan.cards, newItems: plan.newItems });
  let count = readyCards(session, now);
  const eligible = plan.extras?.length ?? 0;
  let batch = extra?.kind === "continue" && extra.batch.day === day ? extra.batch : undefined;
  if (extra?.kind === "offer" && count === 0 && eligible > 0) {
    batch = { day, remaining: Math.min(extra.count, eligible) };
  }
  const offered = batch && batch.remaining > 0 ? plan.extras?.slice(0, batch.remaining) : undefined;
  const usingBatch = (offered?.length ?? 0) > 0;
  if (offered) {
    session = { ...session, newItems: offered };
    count = readyCards(session, now);
  }
  const readiness: SourceReadiness =
    count > 0
      ? { kind: "ready", count }
      : eligible > 0
        ? { kind: "extra", count: eligible }
        : { kind: "none", nextAt: nextSourceReview(input, plan.cards) };
  return { cards: plan.cards, session, readiness, batch, usingBatch };
}

/** Make the new-item queue again without resetting the running session's order or counts (SCH-27). */
export function planSessionNewItems(
  input: Omit<DayInput, "cards"> & { cards: ReadonlyMap<string, Card> },
  batch?: ExtraBatch,
) {
  const capacity = batch?.day === learningDay(input.now, input.timeZone) ? batch.remaining : 0;
  // Only rated siblings of still-new directions can hold back an introduction.
  // The running session already has its review queues (SCH-27).
  const cards: Card[] = [];
  for (const { skillId } of input.newItems) {
    if (input.marked?.has(skillId)) continue;
    const other = otherDirection(skillId);
    const card = other === undefined ? undefined : input.cards.get(other);
    if (card) cards.push(card);
  }
  const plan = allocateDay({ ...input, cards }, capacity);
  return { newItems: plan.extras ?? plan.newItems, usingBatch: plan.extras !== undefined };
}

/** A held-back card cannot be the next review before the next learning day (VOC-3). */
function nextSourceReview(
  { cards, now, timeZone, marked }: DayInput,
  ready: readonly Card[],
): Date | undefined {
  const next = nextDueAt(ready, timeZone);
  if (cards.length === ready.length) return next;
  const tomorrow = dayStart(addDays(learningDay(now, timeZone), 1), timeZone);
  if (next && next <= tomorrow) return next;
  const available = new Set(ready);
  const held = nextDueAt(
    cards.filter((card) => !available.has(card) && !marked?.has(card.cardId)),
    timeZone,
  );
  if (!held) return next;
  if (held < tomorrow) return tomorrow;
  return !next || held < next ? held : next;
}

/** For one source, also collect eligible introductions when the shared budget is exhausted. */
function allocateDay(input: DayInput, extraLimit = 0): DayPlan & { extras?: string[] } {
  const { cards, newItems, events, resets = [], marked, now, timeZone } = input;
  const { newPerDay = NEW_ITEMS_PER_DAY } = input;
  const held = heldBack({ cards, events, now, timeZone });
  const resetsOf = bySkill(resets);
  const introduced = introductions(events, resetsOf);
  const introducedNow = ratedOn(introduced, now, timeZone).filter(
    (event) => !marked?.has(event.skillId),
  );
  const introducedOf = bySkill(introduced);

  /** When the word's other direction was introduced before `at`, unless it was started over since. */
  const otherSince = (skillId: string, at?: ReviewEvent): Date | undefined => {
    const other = otherDirection(skillId);
    if (!other) return;
    let since: Date | undefined;
    for (const event of introducedOf.get(other) ?? []) {
      if (at && compareMoments(event.ratedAt, event.id, at.ratedAt, at.id) >= 0) continue;
      const startedOver = (resetsOf.get(other) ?? []).some(
        (reset) => !isAfter(event, reset) && (!at || isAfter(at, reset)),
      );
      if (!startedOver) since = event.ratedAt;
    }
    return since;
  };

  // Each source's queues, and how many of each sort it introduced today.
  interface Turn {
    order: number;
    fresh: NewItem[];
    second: { skillId: string; since: Date }[];
    freshToday: number;
    secondToday: number;
  }
  const turns = new Map<string, Turn>();
  const isNew = new Set(newItems.map((item) => item.skillId));
  for (const item of newItems) {
    const { skillId } = item;
    if (held.has(skillId) || marked?.has(skillId)) continue;
    const feed = feedOf(skillId);
    let turn = turns.get(feed);
    if (!turn) {
      turn = { order: item.sourceOrder, fresh: [], second: [], freshToday: 0, secondToday: 0 };
      turns.set(feed, turn);
    }
    const other = otherDirection(skillId);
    if (other && !isNew.has(other)) {
      turn.second.push({ skillId, since: otherSince(skillId) ?? new Date(0) });
    } else if (!other || isFirstDirection(skillId) || held.has(other)) {
      turn.fresh.push(item);
    }
  }
  for (const event of introducedNow) {
    const turn = turns.get(feedOf(event.skillId));
    if (!turn) continue;
    if (otherSince(event.skillId, event)) turn.secondToday++;
    else turn.freshToday++;
  }
  for (const turn of turns.values()) {
    turn.fresh.sort((a, b) => a.position - b.position);
    turn.second.sort((a, b) => compareMoments(a.since, a.skillId, b.since, b.skillId));
  }

  const inOrder = [...turns.values()].sort((a, b) => a.order - b.order);
  const next: string[] = [];
  const normal = newPerDay - introducedNow.length;
  const left = normal > 0 ? normal : extraLimit;
  while (next.length < left) {
    // The source that introduced the fewest today, the one added first among equals (SCH-6).
    let turn: Turn | undefined;
    for (const other of inOrder) {
      if (other.fresh.length + other.second.length === 0) continue;
      const introducedByOther = other.freshToday + other.secondToday;
      if (!turn || introducedByOther < turn.freshToday + turn.secondToday) turn = other;
    }
    if (!turn) break;
    // Of the sort it introduced fewer of, a new item when equal (VOC-4).
    const takesSecond = turn.fresh.length === 0 || turn.secondToday < turn.freshToday;
    const second = takesSecond ? turn.second.shift() : undefined;
    const item = second ?? turn.fresh.shift();
    if (!item) break;
    next.push(item.skillId);
    if (second) turn.secondToday++;
    else turn.freshToday++;
  }
  const ready = cards.filter((card) => !held.has(card.cardId) && !marked?.has(card.cardId));
  return normal <= 0 && extraLimit > 0
    ? { cards: ready, newItems: [], extras: next }
    : { cards: ready, newItems: next };
}
