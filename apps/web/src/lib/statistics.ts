import {
  type DayCount,
  history,
  type QuoteCounts,
  quoteCounts,
  type Recalls,
  recalls,
} from "@notablia/scheduler";
import { type DeviceDb, deviceDb } from "./db";
import { deviceTimeZone, type StartData } from "./start";

/** What **Progress** counts from the whole log (docs/architecture/statistics.md, DEV-18). */
export interface StatisticsData {
  recalls: Recalls;
  /** The last 30 days, oldest first (STAT-7). */
  history: DayCount[];
  /** Null without a feedback on a quote in the last 30 days (STAT-12). */
  quotes: QuoteCounts | null;
}

/** What **Progress** shows: the log's numbers, and those the page already has. */
export type ProgressData = StatisticsData & Pick<StartData, "forecast">;

/** How many events **Progress** is made of, by sort: another number means there is something new. */
export async function countEvents(db: DeviceDb = deviceDb()): Promise<string> {
  const counts = [db.reviews.count(), db.resurfaceEvents.count(), db.resetEvents.count()];
  return (await Promise.all(counts)).join(" ");
}

/**
 * The statistics, counted from the local database only (STAT-1), or null
 * before the first rating or feedback (STAT-2). Every event counts, also
 * those of paused and removed sources (STAT-4).
 */
export async function readStatistics(
  now: Date,
  timeZone: string = deviceTimeZone(),
  db: DeviceDb = deviceDb(),
): Promise<StatisticsData | null> {
  const [reviews, feedback, resets] = await Promise.all([
    db.reviews.toArray(),
    db.resurfaceEvents.toArray(),
    db.resetEvents.toArray(),
  ]);
  if (reviews.length === 0 && feedback.length === 0) return null;

  const quotes = quoteCounts({ feedback, now, timeZone });
  return {
    recalls: recalls({ reviews, resets, now, timeZone }),
    history: history({ reviews, feedback, now, timeZone }),
    quotes: quotes.cameBack > 0 ? quotes : null,
  };
}
