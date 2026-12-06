import { type Card, createScheduler, type Rating, type Scheduler } from "../src/index.ts";

export const scheduler: Scheduler = await createScheduler();
export const TZ = "Europe/Berlin";
export const MIN = 60_000;
export const DAY = 24 * 60 * MIN;

export const at = (iso: string) => new Date(iso);
export const later = (from: Date, ms: number) => new Date(from.getTime() + ms);

/** A card rated in turn with the given ratings, each at its due time or `start`. */
export function rated(skillId: string, start: Date, ratings: Rating[]): Card {
  let card = scheduler.newCard(skillId, start);
  let now = start;
  for (const rating of ratings) {
    card = scheduler.rate(card, rating, now);
    now = card.dueAt;
  }
  return card;
}
