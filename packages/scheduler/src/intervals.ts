// How long until a card comes back, in the unit a rating button shows (SCH-2).
// The app turns it into text with its message catalogue.

export type IntervalUnit = "min" | "h" | "d" | "mo" | "y";

export interface Interval {
  amount: number;
  unit: IntervalUnit;
}

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
const MONTH = (365 / 12) * DAY;
const YEAR = 365 * DAY;

/**
 * Under an hour in minutes, under a day in hours, under 31 days in days,
 * under a year in months, then years. Whole units, years with one decimal.
 * The unit follows the rounded value, so 59.7 minutes is "1 h", not "60 min".
 */
export function interval(ms: number): Interval {
  const minutes = Math.max(1, Math.round(ms / MINUTE));
  if (minutes < 60) return { amount: minutes, unit: "min" };
  const hours = Math.round(ms / HOUR);
  if (hours < 24) return { amount: hours, unit: "h" };
  const days = Math.round(ms / DAY);
  if (days < 31) return { amount: days, unit: "d" };
  const months = Math.round(ms / MONTH);
  if (months < 12) return { amount: months, unit: "mo" };
  return { amount: Math.round((ms / YEAR) * 10) / 10, unit: "y" };
}
