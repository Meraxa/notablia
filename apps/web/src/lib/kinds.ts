import type { ItemRow } from "./db";

// What this version of the app can learn (KIND-5).
// docs/architecture/item-kinds.md, "Rules".

/** A concept's content (feed-format.md, "Concept"). */
export interface ConceptContent {
  term: string;
  body: string;
}

/**
 * The kinds this app learns, each with the policies it learns them with. An
 * item of another kind or policy stays on the device and is left out until an
 * app that knows it starts (KIND-5).
 */
const LEARNS: Readonly<Record<string, readonly string[]>> = {
  concept: ["memorize"],
};

/** Whether this app learns the item (KIND-5). */
export function learns(item: Pick<ItemRow, "kind" | "policy">): boolean {
  return LEARNS[item.kind]?.includes(item.policy) ?? false;
}

/** The content of a concept, or null when the item isn't one or its content is broken. */
export function conceptContent(item: Pick<ItemRow, "kind" | "content">): ConceptContent | null {
  const { term, body } = item.content;
  return item.kind === "concept" && typeof term === "string" && typeof body === "string"
    ? { term, body }
    : null;
}
