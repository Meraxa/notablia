// Learning days (SCH-4, SCH-5): a day starts at 4:00 in the device's time
// zone. Plain Intl, so it runs in Node and in the browser alike.
import { type Card, isLearning } from "./scheduler.ts";

export const DAY_START_HOUR = 4;

const HOUR = 3_600_000;
const DAY = 24 * HOUR;

const formatters = new Map<string, Intl.DateTimeFormat>();

function formatter(timeZone: string): Intl.DateTimeFormat {
  let format = formatters.get(timeZone);
  if (!format) {
    format = new Intl.DateTimeFormat("en-US", {
      timeZone,
      hourCycle: "h23",
      year: "numeric",
      month: "numeric",
      day: "numeric",
      hour: "numeric",
      minute: "numeric",
      second: "numeric",
    });
    formatters.set(timeZone, format);
  }
  return format;
}

/** The wall-clock time in a time zone, as if it were UTC. */
function wallClock(at: number, timeZone: string): number {
  const parts: Record<string, number> = {};
  for (const { type, value } of formatter(timeZone).formatToParts(at)) {
    if (type !== "literal") parts[type] = Number(value);
  }
  return Date.UTC(
    parts.year ?? 0,
    (parts.month ?? 1) - 1,
    parts.day ?? 1,
    parts.hour ?? 0,
    parts.minute ?? 0,
    parts.second ?? 0,
  );
}

function isoDate(utcMidnight: number): string {
  return new Date(utcMidnight).toISOString().slice(0, 10);
}

/** The learning day an instant belongs to, as YYYY-MM-DD (SCH-4). */
export function learningDay(at: Date, timeZone: string): string {
  const shifted = wallClock(at.getTime(), timeZone) - DAY_START_HOUR * HOUR;
  return isoDate(Math.floor(shifted / DAY) * DAY);
}

/** When a learning day starts: 4:00 in the time zone (SCH-4). */
export function dayStart(day: string, timeZone: string): Date {
  const [year, month, date] = day.split("-").map(Number) as [number, number, number];
  const wanted = Date.UTC(year, month - 1, date, DAY_START_HOUR);
  // The offset at a guess, then at the result, which differs only across a
  // daylight saving change.
  let at = wanted - (wallClock(wanted, timeZone) - wanted);
  at = wanted - (wallClock(at, timeZone) - at);
  return new Date(at);
}

/** The learning day `days` after `day`, both as YYYY-MM-DD. */
export function addDays(day: string, days: number): string {
  return isoDate(Date.parse(day) + days * DAY);
}

/** From when a card may be shown: its due time, or for a review card the start of its due day (SCH-5). */
export function availableAt(card: Card, timeZone: string): Date {
  if (isLearning(card)) return card.dueAt;
  return dayStart(learningDay(card.dueAt, timeZone), timeZone);
}

/**
 * Tells whether a rated card is due at `now` (SCH-5). A card that was never
 * rated is a new item, not due. A review card is due from the start of its due
 * day, so when its due time comes before today ends: worked out once, it
 * serves thousands of cards (DEV-16).
 */
export function dueCheck(now: Date, timeZone: string): (card: Card) => boolean {
  const tomorrow = dayStart(addDays(learningDay(now, timeZone), 1), timeZone);
  return (card) => {
    if (card.scheduleStatus === "new") return false;
    return isLearning(card) ? card.dueAt <= now : card.dueAt < tomorrow;
  };
}

/** Whether one rated card is due (SCH-5). */
export function isDue(card: Card, now: Date, timeZone: string): boolean {
  return dueCheck(now, timeZone)(card);
}
