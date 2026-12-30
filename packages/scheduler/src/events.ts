// Review events (SCH-15), reset events (UPD-11) and rebuilding a card from
// them (SCH-16).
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
  /**
   * The device's offset from UTC when it was rated, in minutes east of UTC
   * (60 in Berlin in winter), so every device puts it on the same learning
   * day (DEV-13).
   */
  utcOffset: number;
}

/**
 * A skill started over (UPD-11): its card is rebuilt from the review events
 * after it only, so the skill is new again. The earlier events stay.
 */
export interface ResetEvent {
  /** UUIDv7, so IDs sort by creation time. */
  id: string;
  skillId: string;
  /** The item's new revision, the one the user starts over with. */
  revision: string;
  resetAt: Date;
  /** The device's offset from UTC when it was made, in minutes east of UTC (DEV-13). */
  utcOffset: number;
}

/** A decision to stop or resume asking for a skill, separate from its card (SCH-30). */
export interface MarkEvent {
  id: string;
  kind: "mark" | "unmark";
  skillId: string;
  revision: string;
  markedAt: Date;
  utcOffset: number;
}

export function recordMark(input: Omit<MarkEvent, "id">): MarkEvent {
  return { id: uuidv7(input.markedAt), ...input };
}

/** The last decision for each skill wins, regardless of arrival order (SCH-30, SYNC-6). */
export function markedSkills(events: readonly MarkEvent[]): ReadonlySet<string> {
  const latest = new Map<string, MarkEvent>();
  for (const event of events) {
    const last = latest.get(event.skillId);
    if (!last || compareMoments(event.markedAt, event.id, last.markedAt, last.id) > 0) {
      latest.set(event.skillId, event);
    }
  }
  const marked = new Set<string>();
  for (const event of latest.values()) {
    if (event.kind === "mark") marked.add(event.skillId);
  }
  return marked;
}

/** An item is marked when all of its skills are marked (VOC-32). */
export function isItemMarked(skills: readonly string[], marked?: ReadonlySet<string>): boolean {
  return marked !== undefined && skills.length > 0 && skills.every((id) => marked.has(id));
}

/** Records starting a skill over (UPD-11). */
export function recordReset(input: Omit<ResetEvent, "id">): ResetEvent {
  return { id: uuidv7(input.resetAt), ...input };
}

/** Events in the order they happened, then by ID (SYNC-6). */
export function compareMoments(aAt: Date, aId: string, bAt: Date, bId: string): number {
  return aAt.getTime() - bAt.getTime() || aId.localeCompare(bId);
}

/** A skill's last reset event, if it has one. */
function lastReset(skillId: string, resets: readonly ResetEvent[]): ResetEvent | undefined {
  let last: ResetEvent | undefined;
  for (const reset of resets) {
    if (reset.skillId !== skillId) continue;
    if (!last || compareMoments(reset.resetAt, reset.id, last.resetAt, last.id) > 0) last = reset;
  }
  return last;
}

/** Whether a review happened after a reset, in the order of SYNC-6. */
export function isAfter(event: ReviewEvent, reset: ResetEvent): boolean {
  return compareMoments(event.ratedAt, event.id, reset.resetAt, reset.id) > 0;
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
    utcOffset: number;
  },
): { card: Card; event: ReviewEvent } {
  const { skillId, revision, rating, shownAt, ratedAt, utcOffset } = input;
  const card = scheduler.rate(input.card ?? scheduler.newCard(skillId, ratedAt), rating, ratedAt);
  return {
    card,
    event: { id: uuidv7(ratedAt), skillId, revision, rating, shownAt, ratedAt, utcOffset },
  };
}

/**
 * A skill's card rebuilt from its review events (SCH-16): in the order they
 * were rated, from a new card created at the first rating, as
 * `rateAndRecord` does. Only the events after the skill's last reset count
 * (UPD-11). Undefined without such events: the skill is new.
 */
export function replay(
  scheduler: Scheduler,
  skillId: string,
  events: readonly ReviewEvent[],
  resets: readonly ResetEvent[] = [],
): Card | undefined {
  const reset = lastReset(skillId, resets);
  const own = events
    .filter((event) => event.skillId === skillId && (!reset || isAfter(event, reset)))
    .sort((a, b) => compareMoments(a.ratedAt, a.id, b.ratedAt, b.id));
  const [first] = own;
  if (!first) return;
  let card = scheduler.newCard(skillId, first.ratedAt);
  for (const event of own) card = scheduler.rate(card, event.rating, event.ratedAt);
  return card;
}
