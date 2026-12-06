import { type NewItem, type NextReview, nextReview, today } from "@notablia/scheduler";
import { type DeviceDb, deviceDb, recallSkill } from "./db";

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
  const order = new Map(sources.map((source, index) => [source.feedId, index]));
  const rated = new Set(cards.map((card) => card.cardId));
  const newItems: NewItem[] = items.flatMap((item) => {
    const skillId = recallSkill(item.feedId, item.itemId);
    const sourceOrder = order.get(item.feedId);
    return sourceOrder === undefined || rated.has(skillId)
      ? []
      : [{ skillId, sourceOrder, position: item.position }];
  });
  const counts = today({ cards, newItems, events, now, timeZone });
  return {
    sources: sources.map(({ feedId, title, itemCount }) => ({ feedId, title, itemCount })),
    due: counts.due,
    newToday: counts.newToday,
    next: counts.nextAt ? nextReview(counts.nextAt, now, timeZone) : null,
  };
}
