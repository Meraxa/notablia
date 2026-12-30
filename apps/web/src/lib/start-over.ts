import { learns, skillsOf } from "@/kinds";
import { readLessonEvents } from "./courses";
import { type DeviceDb, deviceDb, type ItemRow, studySkill } from "./db";
import { recordResets } from "./device-data";
import { isMarked, type Learned, recorded } from "./item-actions";
import { readMarked } from "./marks";

// Starting over with a whole source (SRC-47 to SRC-49, CRS-20).
// docs/architecture/sources.md, "Start over with a source".

/** What starting over with a source takes away, and what it leaves, for the question (SRC-48). */
export interface SourceLoss {
  /** Items that lose their schedule. */
  schedules: number;
  /** Finished lessons, updated ones included. */
  lessons: number;
  /** Items marked **Never ask again**, which stay as they are. */
  marks: number;
}

/** Whether an item loses its schedule: it has one, and isn't marked (SRC-47, SRC-49). */
function loses(item: ItemRow, learned: Learned): boolean {
  return (
    item.policy === "memorize" &&
    learns(item) &&
    skillsOf(item).some((id) => learned.cards.has(id)) &&
    !isMarked(item, learned)
  );
}

/** Whether there is something to start over; `finished` is the course's finished lessons. */
export function canStartSourceOver(
  items: readonly ItemRow[],
  learned: Learned,
  finished: number,
): boolean {
  return finished > 0 || (learned.cards.size > 0 && items.some((item) => loses(item, learned)));
}

export function sourceLoss(
  items: readonly ItemRow[],
  learned: Learned,
  finished: number,
): SourceLoss {
  return {
    schedules: items.filter((item) => loses(item, learned)).length,
    lessons: finished,
    marks: items.filter((item) => item.policy === "memorize" && isMarked(item, learned)).length,
  };
}

/**
 * Starts over with a source, in one step (DEV-21): the items of its accepted
 * version that have a card and aren't marked, and its finished lessons, as the
 * device knows them at this moment (SRC-49).
 */
export async function startSourceOver(
  feedId: string,
  at: Date,
  db: DeviceDb = deviceDb(),
): Promise<void> {
  const tables = [
    ...[db.items, db.studyEvents, db.resetEvents, db.cards],
    ...[db.markEvents, db.marked, db.takenBack],
  ];
  await db.transaction("rw", tables, async () => {
    const [items, cards, marked, { studies }] = await Promise.all([
      db.items.where("feedId").equals(feedId).toArray(),
      db.cards.where(":id").startsWith(`${feedId}/`).toArray(),
      readMarked(db),
      readLessonEvents(db, feedId),
    ]);
    const learned = { cards: new Map(cards.map((card) => [card.cardId, card])), marked };
    const finished = new Set(studies.map((event) => event.skillId));
    const over = items.filter((item) =>
      item.policy === "study"
        ? learns(item) && finished.has(studySkill(feedId, item.itemId))
        : loses(item, learned),
    );
    if (over.length > 0) await recordResets(over.map(recorded), at, db);
  });
}
