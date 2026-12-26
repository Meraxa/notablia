// What defines a kind of item (KIND-2).
// docs/architecture/item-kinds.md, "The kind definition"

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
  /** The content fields that hold a media object (MEDIA-1); none when left out. */
  readonly media?: readonly string[];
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
  /** The content the backend stores: exactly the fields the revision covers (KIND-3). */
  content(item: Item): Record<string, unknown>;
}
