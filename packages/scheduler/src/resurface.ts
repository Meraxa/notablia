// Resurfacing quotes (RES-1 to RES-8): the daily draw, its weights and
// feedback factors, and the events feedback records.
// docs/architecture/scheduling.md, "Resurfacing".
import { dayStart, learningDay } from "./days.ts";
import { uuidv7 } from "./events.ts";

/** Quotes drawn per learning day unless the user changed the setting (RES-1). */
export const QUOTES_PER_DAY = 3;
/** A quote seen on one of this many last learning days isn't drawn (RES-2). */
export const QUIET_DAYS = 7;
/** A quote never seen counts as seen this many days ago (RES-3). */
export const NEVER_SEEN_DAYS = 30;
/** The feedback factor's bounds (RES-4). */
export const MIN_FACTOR = 1 / 8;
export const MAX_FACTOR = 4;

const DAY = 24 * 60 * 60_000;

/** The feedback on a quote: **Less often**, **Fine** or **More often** (RES-6). */
export type Feedback = "less" | "fine" | "more";

/** One feedback on a quote (RES-6), kept like a review event (DEV-12, DEV-13). */
export interface ResurfaceEvent {
  /** UUIDv7, so IDs sort by creation time. */
  id: string;
  skillId: string;
  /** The item's revision when the feedback was given (FEED-6). */
  revision: string;
  feedback: Feedback;
  shownAt: Date;
  givenAt: Date;
  /** The device's offset from UTC when the feedback was given, in minutes east of UTC (DEV-13). */
  utcOffset: number;
}

/** Records the feedback on a quote (RES-6). */
export function recordFeedback(input: Omit<ResurfaceEvent, "id">): ResurfaceEvent {
  return { id: uuidv7(input.givenAt), ...input };
}

/** A quote's feedback factor after its events, in the order they were given (RES-4). */
export function feedbackFactor(events: readonly ResurfaceEvent[]): number {
  let factor = 1;
  for (const event of [...events].sort(byTime)) {
    if (event.feedback === "more") factor = Math.min(MAX_FACTOR, factor * 2);
    if (event.feedback === "less") factor = Math.max(MIN_FACTOR, factor / 2);
  }
  return factor;
}

function byTime(a: ResurfaceEvent, b: ResurfaceEvent): number {
  return a.givenAt.getTime() - b.givenAt.getTime() || a.id.localeCompare(b.id);
}

/** Whole learning days from `from` to `to`, both as YYYY-MM-DD. */
function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(to) - Date.parse(from)) / DAY);
}

/**
 * cyrb53, a 53-bit string hash: the same number on every device, from 32-bit
 * integer arithmetic only.
 */
function hash53(text: string): number {
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    h1 = Math.imul(h1 ^ code, 2654435761);
    h2 = Math.imul(h2 ^ code, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507);
  h1 ^= Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507);
  h2 ^= Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return 2097152 * (h2 >>> 0) + (h1 >>> 0);
}

/** A random number in (0, 1], the same for the same account, day and quote (RES-5). */
function randomFor(account: string, day: string, skillId: string): number {
  return (hash53(`${account}\n${day}\n${skillId}`) + 1) / 2 ** 53;
}

/** A quote that can be drawn today, with its weight (RES-2, RES-3). */
export interface Candidate {
  skillId: string;
  weight: number;
}

/**
 * The quotes that can be drawn on `day`, with their weights (RES-2, RES-3,
 * RES-4), from the events before the day started (RES-5).
 */
export function candidates(input: {
  quotes: readonly string[];
  events: readonly ResurfaceEvent[];
  day: string;
  timeZone: string;
}): Candidate[] {
  const { quotes, events, day, timeZone } = input;
  const start = dayStart(day, timeZone).getTime();
  const own = new Map<string, ResurfaceEvent[]>();
  for (const event of events) {
    if (event.givenAt.getTime() >= start) continue;
    own.set(event.skillId, [...(own.get(event.skillId) ?? []), event]);
  }
  return quotes.flatMap((skillId) => {
    const past = own.get(skillId) ?? [];
    const last = past.reduce<Date | undefined>(
      (latest, event) => (!latest || event.givenAt > latest ? event.givenAt : latest),
      undefined,
    );
    const daysAgo = last ? daysBetween(learningDay(last, timeZone), day) : NEVER_SEEN_DAYS;
    if (daysAgo <= QUIET_DAYS) return [];
    return [{ skillId, weight: daysAgo * feedbackFactor(past) }];
  });
}

/**
 * Every quote that can be drawn on `day`, in the order the draw takes them
 * (RES-3, RES-5). Each quote gets its own random number from the account, the
 * day and the quote; ordering by that number scaled by the weight is a
 * weighted draw without replacement (Efraimidis and Spirakis). The first n
 * are the day's draw for n quotes per day (RES-8).
 */
export function drawOrder(input: {
  candidates: readonly Candidate[];
  account: string;
  day: string;
}): string[] {
  const { account, day } = input;
  return input.candidates
    .map(({ skillId, weight }) => ({
      skillId,
      key: Math.log(randomFor(account, day, skillId)) / weight,
    }))
    .sort((a, b) => b.key - a.key || a.skillId.localeCompare(b.skillId))
    .map(({ skillId }) => skillId);
}

/** Today's quotes (RES-7). */
export interface TodaysQuotes {
  /** The drawn quotes still to show today, in the order they come. */
  left: string[];
  /** Quotes with feedback today. */
  done: number;
}

/**
 * Today's quotes (RES-1 to RES-8): the day's draw of up to `perDay` quotes,
 * less those already done today. Done quotes count towards `perDay`, also
 * after it changed (RES-8).
 */
export function quotesForToday(input: {
  /** The skill IDs of the user's quotes. */
  quotes: readonly string[];
  events: readonly ResurfaceEvent[];
  /** The account's ID, which seeds the draw (RES-5). */
  account: string;
  now: Date;
  timeZone: string;
  perDay?: number;
}): TodaysQuotes {
  const { quotes, events, account, now, timeZone, perDay = QUOTES_PER_DAY } = input;
  const day = learningDay(now, timeZone);
  const start = dayStart(day, timeZone).getTime();
  const doneToday = new Set(
    events.filter((event) => event.givenAt.getTime() >= start).map((event) => event.skillId),
  );
  const order = drawOrder({
    candidates: candidates({ quotes, events, day, timeZone }),
    account,
    day,
  });
  const left = order
    .slice(0, Math.max(0, perDay))
    .filter((skillId) => !doneToday.has(skillId))
    .slice(0, Math.max(0, perDay - doneToday.size));
  return { left, done: doneToday.size };
}
