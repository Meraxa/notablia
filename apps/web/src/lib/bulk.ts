import type { EntityTable, Table } from "dexie";

// Reading and deleting thousands of rows, in the way that is fast with Dexie
// (docs/architecture/device-data.md, DEV-16 and DEV-21).

/**
 * The events of some skills. Each skill is a read of its own: `anyOf` steps
 * through the index one event at a time, which takes 20 times as long.
 */
export async function ofSkills<Event extends { id: string; skillId: string }>(
  table: EntityTable<Event, "id">,
  skillIds: Iterable<string>,
): Promise<Event[]> {
  const reads = Array.from(skillIds, (id) => table.where("skillId").equals(id).toArray());
  return (await Promise.all(reads)).flat();
}

/**
 * Deletes rows by their keys. When thousands of them are all there are, such
 * as the cards of someone who learns one vocabulary, the table is emptied
 * instead: noting each deleted key for the open pages takes most of the time.
 */
export async function deleteRows<Row>(
  table: Table<Row, string>,
  keys: readonly string[],
): Promise<void> {
  if (keys.length >= 1000) {
    const gone = new Set(keys);
    if ((await table.toCollection().primaryKeys()).every((key) => gone.has(key))) {
      return table.clear();
    }
  }
  await table.bulkDelete([...keys]);
}
