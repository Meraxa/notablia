import {
  type Card,
  type Interval,
  interval,
  introducedToday,
  newItemsForToday,
  nextCard,
  type Pick,
  type Rating,
  rateAndRecord,
  recordRating,
  type Scheduler,
  type Session,
  startSession,
} from "@notablia/scheduler";
import { type DeviceDb, deviceDb, recallSkill, utcOffset } from "./db";
import { recordReview } from "./device-data";
import { conceptContent, learns } from "./kinds";
import { newItemsOf } from "./start";

// A session on the device (SCH-9 to SCH-15, DEV-7).
// docs/architecture/scheduling.md, "Sessions".

/** What a card shows: the item's term and body, and where it comes from. */
export interface SessionItem {
  skillId: string;
  revision: string;
  source: string;
  term: string;
  body: string;
  url: string | null;
}

/**
 * A running session: the scheduler's order, and the items and cards it uses.
 * Items are read when it starts, so a download meanwhile doesn't change it (DEV-7).
 */
export interface Learning {
  scheduler: Scheduler;
  session: Session;
  timeZone: string;
  items: ReadonlyMap<string, SessionItem>;
  /** The current state of every card the session may show, by skill ID. */
  cards: ReadonlyMap<string, Card>;
}

/** The card to show, and when it would come back with each rating (SCH-2). */
export interface Shown {
  pick: Pick;
  item: SessionItem;
  intervals: Record<Rating, Interval>;
}

/** A session with every due card and today's remaining new items (SCH-9). */
export async function openSession(
  scheduler: Scheduler,
  now: Date,
  timeZone: string,
  db: DeviceDb = deviceDb(),
): Promise<Learning> {
  const [sources, rows, stored, events] = await Promise.all([
    db.sources.orderBy("addedAt").toArray(),
    db.items.toArray(),
    db.cards.toArray(),
    db.reviews.toArray(),
  ]);
  const titles = new Map(sources.map((source) => [source.feedId, source.title]));
  const items = new Map<string, SessionItem>();
  for (const row of rows) {
    const source = titles.get(row.feedId);
    // Items this app doesn't learn stay on the device, out of sessions (KIND-5).
    const content = learns(row) ? conceptContent(row) : null;
    if (source === undefined || !content) continue;
    const skillId = recallSkill(row.feedId, row.itemId);
    items.set(skillId, { skillId, revision: row.revision, source, ...content, url: row.url });
  }
  // A card whose item left the device, with a new version of its source, isn't shown.
  const cards = stored.filter((card) => items.has(card.cardId));
  const fresh = newItemsForToday(
    newItemsOf(sources, rows, stored),
    introducedToday(events, now, timeZone),
  );
  return {
    scheduler,
    timeZone,
    session: startSession({
      // Unlimited until the done screen offers Keep going and Settings the
      // session size (SCH-9, SCH-18), both later in M4a.
      size: Number.POSITIVE_INFINITY,
      cards,
      newItems: fresh.map((item) => item.skillId),
      now,
      timeZone,
    }),
    items,
    cards: new Map(cards.map((card) => [card.cardId, card])),
  };
}

/** The card to show now, or null when the session is done (SCH-10, SCH-11). */
export function showNext(learning: Learning, now: Date): Shown | null {
  const pick = nextCard(learning.session, now);
  const item = pick && learning.items.get(pick.skillId);
  if (!pick || !item) return null;
  const card = learning.cards.get(pick.skillId) ?? learning.scheduler.newCard(pick.skillId, now);
  const intervals = {} as Record<Rating, Interval>;
  for (const { rating, intervalMs } of learning.scheduler.preview(card, now)) {
    intervals[rating] = interval(intervalMs);
  }
  return { pick, item, intervals };
}

/**
 * Rates the shown card: keeps its review event, with the device's offset from
 * UTC (DEV-13), and its new state on the device (SCH-15, DEV-2), and returns
 * the session after it.
 */
export async function rateShown(
  learning: Learning,
  shown: Shown,
  rating: Rating,
  times: { shownAt: Date; ratedAt: Date },
  db: DeviceDb = deviceDb(),
): Promise<Learning> {
  const { card, event } = rateAndRecord(learning.scheduler, {
    skillId: shown.pick.skillId,
    revision: shown.item.revision,
    card: learning.cards.get(shown.pick.skillId),
    rating,
    ...times,
    utcOffset: utcOffset(times.ratedAt),
  });
  await recordReview(event, card, db);
  const cards = new Map(learning.cards);
  cards.set(card.cardId, card);
  return { ...learning, session: recordRating(learning.session, shown.pick, card), cards };
}
