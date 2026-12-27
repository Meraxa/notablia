// Item revisions (FEED-6) and version content hashes.
// docs/architecture/feed-format.md, "Revisions" and "Versions and the content hash".
import {
  type CommandContent,
  type ComparisonContent,
  type ConceptContent,
  type DiagramContent,
  kindOf,
  type LessonContent,
  type ListContent,
  type QuoteContent,
  type VocabContent,
} from "./kinds/index.ts";

/** An item to fingerprint: its kind and the content its kind names. */
export type RevisionInput =
  | ({ kind: "concept" } & ConceptContent)
  | ({ kind: "command" } & CommandContent)
  | ({ kind: "list" } & ListContent)
  | ({ kind: "comparison" } & ComparisonContent)
  | ({ kind: "diagram" } & DiagramContent)
  | ({ kind: "vocab" } & VocabContent)
  | ({ kind: "quote" } & QuoteContent)
  | ({ kind: "lesson" } & LessonContent)
  | { kind: string };

async function sha256(text: string): Promise<string> {
  const digest = await globalThis.crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

/**
 * The revision of an item notablia learns: `sha256:` and the hash of the
 * normalized content its kind names (FEED-6). Throws for a kind it doesn't know.
 */
export async function revision(item: RevisionInput): Promise<string> {
  const kind = kindOf(item.kind);
  if (!kind) throw new Error(`notablia doesn't learn items of the kind "${item.kind}" yet.`);
  return `sha256:${await sha256(JSON.stringify(kind.revisionContent(item)))}`;
}

/** What a version's content hash covers. */
export interface VersionContent {
  format: number;
  source: {
    title: string;
    author?: string;
    homepage?: string;
    language: string;
    description?: string;
    license?: string;
    credits?: ReadonlyArray<{ title: string; author?: string; url?: string; license?: string }>;
  };
  items: ReadonlyArray<{
    id: string;
    kind: string;
    policy: string;
    revision: string;
    url?: unknown;
  }>;
}

/**
 * The hash that identifies a version: format, source fields, and each item's
 * ID, kind, policy, revision and URL, in feed order. Whitespace and key order
 * in the file don't change it.
 */
export async function contentHash(feed: VersionContent): Promise<string> {
  const { title, author, homepage, language, description, license, credits } = feed.source;
  const content = [
    feed.format,
    [
      title,
      author ?? null,
      homepage ?? null,
      language,
      description ?? null,
      license ?? null,
      credits?.map((credit) => [
        credit.title,
        credit.author ?? null,
        credit.url ?? null,
        credit.license ?? null,
      ]) ?? null,
    ],
    feed.items.map(({ id, kind, policy, revision, url }) => [
      id,
      kind,
      policy,
      revision,
      typeof url === "string" ? url : null,
    ]),
  ];
  return `sha256:${await sha256(JSON.stringify(content))}`;
}
