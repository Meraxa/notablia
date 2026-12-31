import { isItemMarked, type MarkEvent } from "@notablia/scheduler";
import { headline, skillsOf } from "@/kinds";
import { type DeviceDb, deviceDb, type ItemRow } from "./db";
import { type Recorded, recordMarks, recordResets } from "./device-data";
import type { Progress } from "./search";

// What the user can do with one item to memorize, or with many at once
// (SCH-31, SRC-40, SRC-45): never ask again, learn again, start over.
// docs/architecture/scheduling.md, "Never ask again" and "Start over".

/** What decides which action changes an item. */
export type Learned = Pick<Progress, "cards" | "marked">;

const marks = (item: ItemRow, { marked }: Learned) => skillsOf(item).some((id) => marked?.has(id));
const cards = (item: ItemRow, { cards }: Learned) => skillsOf(item).some((id) => cards.has(id));

/** Whether **Never ask again** has taken the item out, all of its skills. */
export const isMarked = (item: ItemRow, { marked }: Learned) =>
  isItemMarked(skillsOf(item), marked);

/** Only an item with a card or a mark has something to start over from (SCH-32). */
export const canStartOver = (item: ItemRow, learned: Learned) =>
  item.policy === "memorize" && (cards(item, learned) || marks(item, learned));

/** An item as its events name it. */
export const recorded = (item: ItemRow): Recorded => ({
  skills: skillsOf(item),
  revision: item.revision,
});

/** Marks items or takes them back, every skill of each, in one step (SCH-30, VOC-32, DEV-21). */
export async function markItems(
  items: readonly ItemRow[],
  kind: MarkEvent["kind"],
  at: Date,
  db: DeviceDb = deviceDb(),
): Promise<void> {
  await recordMarks(items.map(recorded), kind, at, db);
}

/** Makes items new again, in one step (SCH-32, DEV-21). */
export async function startItemsOver(
  items: readonly ItemRow[],
  at: Date,
  db: DeviceDb = deviceDb(),
): Promise<void> {
  await recordResets(items.map(recorded), at, db);
}

/** What starting over takes away, for the question before it (SCH-33). */
export interface Loss {
  /** The item's name, when it is only one. */
  name: string | null;
  items: number;
  /** Items with a card. */
  schedules: number;
  /** Items with a mark. */
  marks: number;
}

export function lossOf(items: readonly ItemRow[], learned: Learned): Loss {
  const own = items.filter((item) => canStartOver(item, learned));
  const [first] = own;
  return {
    name: first && own.length === 1 ? headline(first) : null,
    items: own.length,
    schedules: own.filter((item) => cards(item, learned)).length,
    marks: own.filter((item) => marks(item, learned)).length,
  };
}
