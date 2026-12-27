// Files a user adds in the app (docs/architecture/hosted-sources.md, HOST-3).
import { MAX_ITEMS } from "./check.ts";
import { isLearnable } from "./kinds/index.ts";
import { revision } from "./revision.ts";

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** Has the form of a revision, and is the revision of nothing. */
const UNKNOWN_REVISION = `sha256:${"0".repeat(64)}`;

/**
 * Fills in, in place, the revision of each item notablia learns that has none
 * (HOST-3), or with `replace` of every such item, as the revisions tool does.
 * Items it can't learn keep what they have, since they need a revision of
 * their own (FEED-6). An item whose revision can't be computed has a broken
 * field: it gets a revision that is never right, so `checkFeed` names that
 * field instead of the missing revision. Returns how many revisions it computed.
 */
export async function fillRevisions(json: unknown, { replace = false } = {}): Promise<number> {
  if (!isObject(json) || !Array.isArray(json.items)) return 0;
  // checkFeed refuses such a feed before it looks at an item (FEED-3).
  if (json.items.length > MAX_ITEMS) return 0;
  let set = 0;
  for (const item of json.items) {
    if (!isObject(item) || typeof item.kind !== "string" || typeof item.policy !== "string") {
      continue;
    }
    if (!isLearnable({ kind: item.kind, policy: item.policy })) continue;
    if (!replace && item.revision !== undefined) continue;
    let next: string;
    try {
      next = await revision(item as { kind: string });
    } catch {
      // The revisions tool writes the file back, so there it stays as it is.
      if (!replace) item.revision = UNKNOWN_REVISION;
      continue;
    }
    if (item.revision !== next) {
      item.revision = next;
      set++;
    }
  }
  return set;
}
