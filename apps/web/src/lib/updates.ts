// Only the comparison: the package's index also loads the feed check, whose
// schema compiler needs eval, which the app's CSP forbids (APP-9).
import { compareVersions, isBigChange, type VersionItem } from "@notablia/feed/compare";
import { isItemMarked } from "@notablia/scheduler";
import { skillsOf } from "@/kinds";
import { backend } from "./backend";
import type { ItemRow, PendingUpdate } from "./db";
import { sourcesEndpoint } from "./sources";

// Content updates on the device: when the app asks the source function to
// check the user's sources, and what a newer version brings compared with the
// accepted copy (docs/architecture/content-updates.md, UPD-1, UPD-7, UPD-9).

/** A check runs at most this often on a device (UPD-1). */
export const CHECK_EVERY_MS = 10 * 60_000;

const TIMEOUT_MS = 30_000;

/** An item on the device as the comparison takes it. */
export function versionItem(row: ItemRow): VersionItem {
  return {
    id: row.itemId,
    kind: row.kind,
    policy: row.policy,
    revision: row.revision,
    content: row.content,
  };
}

/**
 * What the newest version brings compared with the accepted copy (UPD-5,
 * UPD-7), with its big changes (UPD-9): changed items with a card for at
 * least one of their skills among `cardIds`.
 */
export function pendingUpdate(
  versionId: string,
  accepted: readonly ItemRow[],
  newest: readonly ItemRow[],
  cardIds: ReadonlySet<string>,
  marked?: ReadonlySet<string>,
): PendingUpdate {
  const comparison = compareVersions(accepted.map(versionItem), newest.map(versionItem));
  const feedId = newest[0]?.feedId ?? accepted[0]?.feedId ?? "";
  const big = comparison.changed.filter((change) => {
    const { id: itemId, kind } = change.before;
    const skills = skillsOf({ feedId, itemId, kind });
    return (
      !isItemMarked(skills, marked) &&
      isBigChange(
        change,
        skills.some((id) => cardIds.has(id)),
      )
    );
  }).length;
  return {
    versionId,
    added: comparison.added.length,
    changed: comparison.changed.length,
    removed: comparison.removed.length,
    big,
  };
}

let lastCheck = Number.NEGATIVE_INFINITY;

/** Forgets when the last check ran, so tests start afresh. */
export function resetCheckClock(): void {
  lastCheck = Number.NEGATIVE_INFINITY;
}

/**
 * Asks the source function to check the user's sources (UPD-1): with a
 * connection, at most once every 10 minutes on this device. Resolves to
 * whether it asked and the function answered; a failure changes nothing,
 * and the next occasion asks again.
 */
export async function checkForUpdates(
  now: number = Date.now(),
  send: typeof fetch = (input, init) => globalThis.fetch(input, init),
): Promise<boolean> {
  if (typeof navigator !== "undefined" && !navigator.onLine) return false;
  if (now - lastCheck < CHECK_EVERY_MS) return false;
  lastCheck = now;
  try {
    const { data } = await backend().auth.token();
    if (!data?.token) return false;
    const response = await send(sourcesEndpoint("/check"), {
      method: "POST",
      headers: { authorization: `Bearer ${data.token}` },
      credentials: "omit",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    return response.ok;
  } catch {
    return false;
  }
}
