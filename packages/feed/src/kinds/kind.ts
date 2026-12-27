// What defines a kind of item (KIND-2).
// docs/architecture/item-kinds.md, "The kind definition"

import type { UsedFile } from "../media.ts";

/** A JSON Schema, as plain data. */
export type JsonSchema = { [keyword: string]: unknown };

/**
 * One kind of item, defined once for all of notablia (KIND-2). The feed's
 * schema, the check, the revision and what the backend stores are built from
 * these definitions.
 */
export interface Kind<Item extends { kind: string } = { kind: string }> {
  /** The value of `kind` in a feed. */
  readonly kind: Item["kind"];
  /** What one item of the kind is, for authors and agents. */
  readonly description: string;
  /** The policies an item of the kind may have; the first is its usual one. */
  readonly policies: readonly string[];
  /** The kind's content fields (KIND-1), each with a description. */
  readonly fields: Readonly<Record<string, JsonSchema>>;
  /** The content fields every item of the kind has. */
  readonly required: readonly string[];
  /** The skills an item is learned through (KIND-7). Never renamed once released. */
  readonly skills: readonly string[];
  /**
   * The content fields a learner recalls or reads, in the kind's order, which
   * decide whether a change is a big change (KIND-9, UPD-9).
   */
  readonly tested: readonly string[];
  /**
   * What the revision covers, normalized and in the kind's order, starting
   * with the kind ("Revisions" in feed-format.md).
   */
  revisionContent(item: Item): unknown[];
  /** The files an item uses (MEDIA-1); a kind without media fields leaves it out. */
  files?(item: Item): UsedFile[];
  /** The content the backend stores: exactly the fields the revision covers (KIND-3). */
  content(item: Item): Record<string, unknown>;
}
