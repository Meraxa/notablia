// New items: their order (SCH-6) and how many a learning day introduces (SCH-7).
import { learningDay } from "./days.ts";
import type { ReviewEvent } from "./events.ts";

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

/** How many skills were first rated on the learning day of `now` (SCH-7). */
export function introducedToday(
  events: readonly ReviewEvent[],
  now: Date,
  timeZone: string,
): number {
  const first = new Map<string, Date>();
  for (const event of events) {
    const seen = first.get(event.skillId);
    if (!seen || event.ratedAt < seen) first.set(event.skillId, event.ratedAt);
  }
  const today = learningDay(now, timeZone);
  let count = 0;
  for (const at of first.values()) if (learningDay(at, timeZone) === today) count++;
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
