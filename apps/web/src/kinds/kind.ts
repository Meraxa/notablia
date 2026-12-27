// What the app adds to a kind of @notablia/feed: how it reads, names and
// shows the kind's items. One module per kind under src/kinds/.
// docs/architecture/item-kinds.md, "The kind definition".

import type { UsedFiles } from "./files";

/**
 * A kind as the app knows it. Its members are methods, not function-typed
 * properties, so kinds with different content fit one list in ./index.ts:
 * the content a method gets always comes from the same kind's `read`.
 */
export interface AppKind<Content, Shown> {
  /** The kind's name in the feed, such as `concept` (KIND-1). */
  readonly kind: string;
  /** The policies this app learns the kind with (KIND-5). */
  readonly policies: readonly string[];
  /** The content fields that hold Markdown (FEED-8), shown as Markdown in the changes view. */
  readonly markdownFields: readonly string[];
  /** The item's content, or null when it is broken. */
  read(content: Record<string, unknown>): Content | null;
  /** The files an item uses (MEDIA-1); a kind without media leaves it out. */
  files?(content: Content): UsedFiles;
  /** The item's line in Search and the changes view, such as a concept's term. */
  headline(content: Content): string;
  /** What Search sorts by and searches (search.md, "What is searched"). */
  searchable(content: Content): { name: string; text: string[] };
  /** What the item shows under its headline, as on its card. */
  shown(content: Content): Shown;
}
