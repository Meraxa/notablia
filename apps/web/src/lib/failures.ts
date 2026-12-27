import type { DeviceDb, FailureRow } from "./db";

// What keeps failing between the device and the account, and since when
// (SYNC-14). docs/architecture/sync.md, "What the user sees".

/** Failures show once they have lasted longer than this (SYNC-14, UPD-23). */
export const FAILURE_SHOWS_AFTER_MS = 24 * 60 * 60_000;

/**
 * Runs `run` and remembers since when it fails, until it succeeds again.
 * Without a connection, a failure says nothing about the account.
 */
export async function noting<T>(
  what: FailureRow["what"],
  db: DeviceDb,
  run: () => Promise<T>,
): Promise<T> {
  let result: T;
  try {
    result = await run();
  } catch (error) {
    if (navigator.onLine) await remember(what, db);
    throw error;
  }
  // Signed out meanwhile, it is gone anyway.
  await db.failures.delete(what).catch(() => {});
  return result;
}

async function remember(what: FailureRow["what"], db: DeviceDb): Promise<void> {
  try {
    await db.transaction("rw", db.failures, async () => {
      if (!(await db.failures.get(what))) await db.failures.put({ what, since: new Date() });
    });
  } catch {
    // Signed out meanwhile, or no room: the failure itself matters more.
  }
}

/** What Today says above the counts (SYNC-14). */
export type Problem =
  { what: "saving"; since: Date; count: number } | { what: "sources"; since: Date };

/**
 * What has failed for more than a day, saving first; null for nothing, and
 * without a connection. `waiting` are the reviews still to save: without any,
 * saving can't fail, and those set aside don't count (SYNC-13).
 */
export function problemOf(
  failures: readonly FailureRow[],
  waiting: number,
  online: boolean,
  now: Date,
): Problem | null {
  if (!online) return null;
  const since = (what: FailureRow["what"]) =>
    failures.find(
      (failure) =>
        failure.what === what && now.getTime() - failure.since.getTime() > FAILURE_SHOWS_AFTER_MS,
    )?.since;
  const saving = since("saving");
  if (saving && waiting > 0) return { what: "saving", since: saving, count: waiting };
  const sources = since("sources");
  return sources ? { what: "sources", since: sources } : null;
}
