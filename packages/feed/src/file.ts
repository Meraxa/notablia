// Files a user adds in the app and exports from it.
// docs/architecture/hosted-sources.md, HOST-3 and HOST-11
import { type Feed, type FeedItem, type FORMAT, MAX_ITEMS } from "./check.ts";
import { isLearnable } from "./kinds/index.ts";
import { revision } from "./revision.ts";

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * Fills in, in place, the revision of each item notablia learns that has none
 * (HOST-3), or with `replace` of every such item, as the revisions tool does.
 * Items it can't learn keep what they have, since they need a revision of
 * their own (FEED-6). An item whose revision can't be computed, such as one
 * without its term, is left for `checkFeed` to name. Returns how many
 * revisions it set.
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
      continue;
    }
    if (item.revision !== next) {
      item.revision = next;
      set++;
    }
  }
  return set;
}

/** A version as the backend stores it, read through the Data API. */
export interface StoredVersion {
  format: number;
  source: {
    title: string;
    author?: string | null;
    homepage?: string | null;
    language: string;
    description?: string | null;
    license?: string | null;
    credits?: Feed["source"]["credits"] | null;
  };
  /** The version's items in feed order, each with the content its revision covers (KIND-3). */
  items: ReadonlyArray<{
    id: string;
    kind: string;
    policy: string;
    url?: string | null;
    revision: string;
    content: Readonly<Record<string, unknown>>;
  }>;
}

/**
 * The file of a stored version (HOST-11): `format`, the source's fields, and
 * each item with its ID, kind, policy, content, URL and revision. It passes
 * `checkFeed` as it is, with the version's content hash, unless the version
 * had items notablia can't learn yet, which are never stored (DATA-5).
 */
export function exportFeed(version: StoredVersion): Feed {
  const { title, author, homepage, language, description, license, credits } = version.source;
  // The Data API gives null for a field the feed left out; the file leaves it out again.
  const source: Feed["source"] = {
    title,
    ...(author == null ? {} : { author }),
    ...(homepage == null ? {} : { homepage }),
    language,
    ...(description == null ? {} : { description }),
    ...(license == null ? {} : { license }),
    ...(credits == null ? {} : { credits }),
  };
  return {
    format: version.format as typeof FORMAT,
    source,
    items: version.items.map(
      (item) =>
        ({
          id: item.id,
          kind: item.kind,
          policy: item.policy,
          ...item.content,
          ...(item.url == null ? {} : { url: item.url }),
          revision: item.revision,
        }) as FeedItem,
    ),
  };
}

/**
 * The name of an exported file (HOST-11): the title in lowercase, each run of
 * characters other than a-z and 0-9 as one `-`, none at either end, and
 * `.json`, or `learn.json` when no letter or digit is left.
 */
export function exportFileName(title: string): string {
  const name = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
  return `${name || "learn"}.json`;
}
