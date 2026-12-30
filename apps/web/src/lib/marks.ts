import { compareMoments, type MarkEvent } from "@notablia/scheduler";
import { deleteRows } from "./bulk";
import type { DeviceDb, MarkedRow, MarkRow } from "./db";

// The one place that writes `markEvents`: it keeps the last decision on each
// skill, in `marked` or `takenBack`, in step with them (DEV-20).
// docs/architecture/device-data.md.

/**
 * Reads which skills are marked, without their events (DEV-17). A table of
 * their own for the marked ones makes this a read of its keys alone.
 */
export async function readMarked(db: DeviceDb): Promise<ReadonlySet<string>> {
  return new Set(await db.marked.toCollection().primaryKeys());
}

/** The last decision on each of these skills that has one. */
export async function readDecisions(
  skillIds: readonly string[],
  db: DeviceDb,
): Promise<Map<string, MarkedRow>> {
  const found = new Map<string, MarkedRow>();
  for (const table of [db.marked, db.takenBack]) {
    const open = skillIds.filter((skillId) => !found.has(skillId));
    if (open.length === 0) break;
    // Thousands of single reads take longer than one of a table that isn't much bigger.
    if ((await table.count()) <= 4 * open.length) {
      const wanted = new Set(open);
      for (const row of await table.toArray()) {
        if (wanted.has(row.skillId)) found.set(row.skillId, row);
      }
    } else {
      for (const row of await table.bulkGet(open)) if (row) found.set(row.skillId, row);
    }
  }
  return found;
}

function after(a: MarkEvent | MarkedRow, b: MarkEvent | MarkedRow): boolean {
  return compareMoments(a.markedAt, a.id, b.markedAt, b.id) > 0;
}

/** The last decision on each skill, in the order of SYNC-6. */
export function lastDecisions(events: Iterable<MarkEvent>): MarkedRow[] {
  const last = new Map<string, MarkedRow>();
  for (const { skillId, kind, markedAt, id } of events) {
    const row = { skillId, kind, markedAt, id };
    const seen = last.get(skillId);
    if (!seen || after(row, seen)) last.set(skillId, row);
  }
  return [...last.values()];
}

/**
 * Adds events, the user's own or another device's, in whatever order they
 * happened (SYNC-6). `decided` are the last decisions on their skills, when
 * the caller has read them in the same transaction.
 */
export async function addMarks(
  events: readonly MarkRow[],
  db: DeviceDb,
  decided?: ReadonlyMap<string, MarkedRow>,
): Promise<void> {
  if (events.length === 0) return;
  await db.transaction("rw", db.markEvents, db.marked, db.takenBack, async () => {
    const writes: Promise<unknown>[] = [db.markEvents.bulkAdd(events)];
    const last = lastDecisions(events);
    const known =
      decided ??
      (await readDecisions(
        last.map(({ skillId }) => skillId),
        db,
      ));
    for (const [kind, own, other] of [
      ["mark", db.marked, db.takenBack],
      ["unmark", db.takenBack, db.marked],
    ] as const) {
      const rows = last.filter((row) => {
        const before = known.get(row.skillId);
        return row.kind === kind && (!before || after(row, before));
      });
      const moved = rows.flatMap(({ skillId }) => {
        const before = known.get(skillId);
        return before && before.kind !== kind ? [skillId] : [];
      });
      if (rows.length > 0) writes.push(own.bulkPut(rows));
      if (moved.length > 0) writes.push(deleteRows(other, moved));
    }
    await Promise.all(writes);
  });
}

/** Deletes the marks of a removed source, with their events (HOST-14); `prefix` starts its skill IDs. */
export async function forgetMarks(prefix: string, db: DeviceDb): Promise<void> {
  await db.transaction("rw", db.markEvents, db.marked, db.takenBack, async () => {
    for (const table of [db.markEvents, db.marked, db.takenBack]) {
      await (table as typeof db.marked).where("skillId").startsWith(prefix).delete();
    }
  });
}
