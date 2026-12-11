import { type ItemRow, recallSkill, resurfaceSkill } from "./db";

// What this version of the app can learn (KIND-5).
// docs/architecture/item-kinds.md, "Rules".

/** A concept's content (feed-format.md, "Concept"). */
export interface ConceptContent {
  term: string;
  body: string;
}

/** A quote's content (feed-format.md, "Quote"). */
export interface QuoteContent {
  /** Markdown. */
  text: string;
  work: { type: "book" | "podcast"; title: string; author: string | null };
  /** The author's note, in Markdown; null without one. */
  note: string | null;
}

/**
 * The kinds this app learns, each with the policies it learns them with. An
 * item of another kind or policy stays on the device and is left out until an
 * app that knows it starts (KIND-5).
 */
const LEARNS: Readonly<Record<string, readonly string[]>> = {
  concept: ["memorize", "reference"],
  quote: ["resurface"],
};

/** Whether this app learns the item (KIND-5): it can show it, and Search finds it (SEARCH-1). */
export function learns(item: Pick<ItemRow, "kind" | "policy">): boolean {
  return LEARNS[item.kind]?.includes(item.policy) ?? false;
}

/**
 * Whether the item comes up in sessions and Today's counts: every item the app
 * learns except reference items, which are only searched (KIND-8). Its cards
 * stay when its policy changes; only this decides whether they are used.
 */
export function schedules(item: Pick<ItemRow, "kind" | "policy">): boolean {
  return learns(item) && item.policy !== "reference";
}

/** The skill the app learns an item with: `recall` to memorize, `resurface` to resurface. */
export function skillOf(item: Pick<ItemRow, "feedId" | "itemId" | "policy">): string {
  return item.policy === "resurface"
    ? resurfaceSkill(item.feedId, item.itemId)
    : recallSkill(item.feedId, item.itemId);
}

/** The content of a concept, or null when the item isn't one or its content is broken. */
export function conceptContent(item: Pick<ItemRow, "kind" | "content">): ConceptContent | null {
  const { term, body } = item.content;
  return item.kind === "concept" && typeof term === "string" && typeof body === "string"
    ? { term, body }
    : null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** The content of a quote, or null when the item isn't one or its content is broken. */
export function quoteContent(item: Pick<ItemRow, "kind" | "content">): QuoteContent | null {
  const { text, work, note } = item.content;
  if (item.kind !== "quote" || typeof text !== "string" || !isRecord(work)) return null;
  const { type, title, author } = work;
  if ((type !== "book" && type !== "podcast") || typeof title !== "string") return null;
  return {
    text,
    work: { type, title, author: typeof author === "string" ? author : null },
    note: typeof note === "string" ? note : null,
  };
}
