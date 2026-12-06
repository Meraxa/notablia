// Review events (SCH-15) and rebuilding a card from them (SCH-16).
import type { Card, Rating, Scheduler } from "./scheduler.ts";

/** One rating: the review log is the truth, card states are its cache (SCH-15, SCH-16). */
export interface ReviewEvent {
  /** UUIDv7, so IDs sort by creation time. */
  id: string;
  skillId: string;
  /** The item's revision when it was rated (FEED-6). */
  revision: string;
  rating: Rating;
  shownAt: Date;
  ratedAt: Date;
}

/** A UUIDv7 (RFC 9562): 48 bits of Unix milliseconds, then random bits. */
export function uuidv7(now: Date = new Date()): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  let ms = now.getTime();
  for (let i = 5; i >= 0; i--) {
    bytes[i] = ms % 256;
    ms = Math.floor(ms / 256);
  }
  bytes[6] = 0x70 | ((bytes[6] ?? 0) & 0x0f);
  bytes[8] = 0x80 | ((bytes[8] ?? 0) & 0x3f);
  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

/** Rates a card and records the event that says so (SCH-15). */
export function rateAndRecord(
  scheduler: Scheduler,
  input: {
    skillId: string;
    revision: string;
    card: Card | undefined;
    rating: Rating;
    shownAt: Date;
    ratedAt: Date;
  },
): { card: Card; event: ReviewEvent } {
  const { skillId, revision, rating, shownAt, ratedAt } = input;
  const card = scheduler.rate(input.card ?? scheduler.newCard(skillId, ratedAt), rating, ratedAt);
  return { card, event: { id: uuidv7(ratedAt), skillId, revision, rating, shownAt, ratedAt } };
}

/**
 * A skill's card rebuilt from its review events (SCH-16): in the order they
 * were rated, from a new card created at the first rating, as
 * `rateAndRecord` does. Undefined without events.
 */
export function replay(
  scheduler: Scheduler,
  skillId: string,
  events: readonly ReviewEvent[],
): Card | undefined {
  const own = events
    .filter((event) => event.skillId === skillId)
    .sort((a, b) => a.ratedAt.getTime() - b.ratedAt.getTime() || a.id.localeCompare(b.id));
  const [first] = own;
  if (!first) return;
  let card = scheduler.newCard(skillId, first.ratedAt);
  for (const event of own) card = scheduler.rate(card, event.rating, event.ratedAt);
  return card;
}
