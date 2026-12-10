import { type Card, type NewItem, type NextReview, nextReview, today } from "@notablia/scheduler";
import { type DeviceDb, deviceDb, type ItemRow, recallSkill, type SourceRow } from "./db";
import { learns } from "./kinds";

// What the start screen shows, read from the local database (SCH-8, DEV-9).

export interface StartSource {
  feedId: string;
  title: string;
  itemCount: number;
}

export interface StartData {
  /** In the order they were added (SCH-6). */
  sources: StartSource[];
  due: number;
  newToday: number;
  /** With nothing left today, when the next review comes; null without any. */
  next: NextReview | null;
}

/** The device's time zone: learning days start at 4:00 in it (SCH-4). */
export function deviceTimeZone(): string {
  return Intl.DateTimeFormat().resolvedOptions().timeZone;
}

/**
 * The items whose skill has no card yet, with their place in the order new
 * items are introduced (SCH-6). Items of a source no longer on the device,
 * and items this app doesn't learn (KIND-5), are left out.
 */
export function newItemsOf(
  sources: readonly SourceRow[],
  items: readonly ItemRow[],
  cards: readonly Card[],
): NewItem[] {
  const order = new Map(sources.map((source, index) => [source.feedId, index]));
  const rated = new Set(cards.map((card) => card.cardId));
  return items.flatMap((item) => {
    const skillId = recallSkill(item.feedId, item.itemId);
    const sourceOrder = order.get(item.feedId);
    return sourceOrder === undefined || rated.has(skillId) || !learns(item)
      ? []
      : [{ skillId, sourceOrder, position: item.position }];
  });
}

export async function readStart(
  now: Date,
  timeZone: string = deviceTimeZone(),
  db: DeviceDb = deviceDb(),
): Promise<StartData> {
  const [sources, items, cards, events] = await Promise.all([
    db.sources.orderBy("addedAt").toArray(),
    db.items.toArray(),
    db.cards.toArray(),
    db.reviews.toArray(),
  ]);
  const newItems = newItemsOf(sources, items, cards);
  const counts = today({ cards, newItems, events, now, timeZone });
  return {
    sources: sources.map(({ feedId, title, itemCount }) => ({ feedId, title, itemCount })),
    due: counts.due,
    newToday: counts.newToday,
    next: counts.nextAt ? nextReview(counts.nextAt, now, timeZone) : null,
  };
}
