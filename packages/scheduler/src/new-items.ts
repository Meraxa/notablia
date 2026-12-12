// New items: their order (SCH-6) and how many a learning day introduces (SCH-7).
import { learningDay } from "./days.ts";
import { isAfter, type ResetEvent, type ReviewEvent } from "./events.ts";

/** At most this many new items a learning day, over all sources (SCH-7). */
export const NEW_ITEMS_PER_DAY = 10;

export interface NewItem {
  skillId: string;
  /** The source's place in the order sources were added (0 for the first). */
  sourceOrder: number;
  /** The item's place in its feed. */
  position: number;
}

/** Sources in the order they were added, each in feed order (SCH-6). */
export function orderNewItems<T extends NewItem>(items: readonly T[]): T[] {
  return [...items].sort((a, b) => a.sourceOrder - b.sourceOrder || a.position - b.position);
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
): number {
  const resetsOf = new Map<string, ResetEvent[]>();
  for (const reset of resets) {
    const own = resetsOf.get(reset.skillId) ?? [];
    own.push(reset);
    resetsOf.set(reset.skillId, own);
  }
  // The first rating of each stretch between resets, keyed by skill and stretch.
  const first = new Map<string, ReviewEvent>();
  for (const event of events) {
    const stretch = (resetsOf.get(event.skillId) ?? []).filter((reset) =>
      isAfter(event, reset),
    ).length;
    const key = `${stretch} ${event.skillId}`;
    const seen = first.get(key);
    if (
      !seen ||
      event.ratedAt < seen.ratedAt ||
      (event.ratedAt.getTime() === seen.ratedAt.getTime() && event.id < seen.id)
    ) {
      first.set(key, event);
    }
  }
  const today = learningDay(now, timeZone);
  let count = 0;
  for (const event of first.values()) if (learningDay(event.ratedAt, timeZone) === today) count++;
  return count;
}

/** The new items still to introduce today, in order (SCH-6, SCH-7). */
export function newItemsForToday<T extends NewItem>(
  items: readonly T[],
  introduced: number,
  limit = NEW_ITEMS_PER_DAY,
): T[] {
  return orderNewItems(items).slice(0, Math.max(0, limit - introduced));
}
