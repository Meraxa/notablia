// Exporting a stored version as a file (docs/architecture/hosted-sources.md, HOST-11).
// The app imports this module on its own, so it imports nothing at run time:
// the feed checks, and the schema validator with them, stay out of the app.
import type { Feed, FeedItem, FORMAT } from "./check.ts";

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
