import {
  type DayCount,
  forecast,
  history,
  type ItemStates,
  itemStates,
  type QuoteCounts,
  quoteCounts,
  type Recalls,
  recalls,
} from "@notablia/scheduler";
import { schedules, skillsOf } from "@/kinds";
import { type DeviceDb, deviceDb } from "./db";
import { activeSources, deviceTimeZone, scheduledCards } from "./start";

/** How far the user is in a source (STAT-11). */
export interface SourceStates extends ItemStates {
  feedId: string;
  title: string;
}

/** What the Statistics screen shows (docs/architecture/statistics.md). */
export interface StatisticsData {
  recalls: Recalls;
  /** The last 30 days, oldest first (STAT-7). */
  history: DayCount[];
  /** The 14 days after today, tomorrow first (STAT-8). */
  forecast: DayCount[];
  /** The sources with memorize items, in the order they were added (STAT-11). */
  sources: SourceStates[];
  /** Null without a feedback on a quote in the last 30 days (STAT-12). */
  quotes: QuoteCounts | null;
}

/**
 * The statistics, counted from the local database only (STAT-1), or null
 * before the first rating or feedback (STAT-2). Every event counts, also
 * those of paused and removed sources (STAT-4); the forecast leaves out
 * paused sources and items a source no longer holds (STAT-8).
 */
export async function readStatistics(
  now: Date,
  timeZone: string = deviceTimeZone(),
  db: DeviceDb = deviceDb(),
): Promise<StatisticsData | null> {
  const [sources, items, cards, reviews, feedback, resets] = await Promise.all([
    db.sources.orderBy("addedAt").toArray(),
    db.items.toArray(),
    db.cards.toArray(),
    db.reviews.toArray(),
    db.resurfaceEvents.toArray(),
    db.resetEvents.toArray(),
  ]);
  if (reviews.length === 0 && feedback.length === 0) return null;

  // Each memorize item's skills, by source: an item counts once (STAT-10).
  const memorized = new Map<string, string[][]>();
  for (const item of items) {
    if (!schedules(item) || item.policy !== "memorize") continue;
    const own = memorized.get(item.feedId);
    if (own) own.push(skillsOf(item));
    else memorized.set(item.feedId, [skillsOf(item)]);
  }
  const cardOf = new Map(cards.map((card) => [card.cardId, card]));
  const quotes = quoteCounts({ feedback, now, timeZone });
  return {
    recalls: recalls({ reviews, resets, now, timeZone }),
    history: history({ reviews, feedback, now, timeZone }),
    forecast: forecast({
      cards: scheduledCards(activeSources(sources, now), items, cards),
      now,
      timeZone,
    }),
    sources: sources.flatMap(({ feedId, title }) => {
      const own = memorized.get(feedId);
      return own ? [{ feedId, title, ...itemStates(own, cardOf) }] : [];
    }),
    quotes: quotes.cameBack > 0 ? quotes : null,
  };
}
