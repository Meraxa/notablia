import { type ItemRow, recallSkill, resurfaceSkill, studySkill } from "@/lib/db";
import { type ConceptContent, type ConceptShown, concept } from "./concept";
import type { AppKind } from "./kind";
import { type LessonContent, type LessonShown, type LessonStep, lesson } from "./lesson";
import { type QuoteContent, type QuoteShown, quote } from "./quote";

// The kinds this version of the app learns, each in its own folder (KIND-5).
// docs/architecture/item-kinds.md, "The kind definition" and "Rules". Adding
// a kind adds its folder and one entry in KINDS.

export type { ConceptContent, LessonContent, LessonStep, QuoteContent };

/** What an item shows under its headline, as on its card: in Search and the changes view. */
export type ShownContent = ConceptShown | QuoteShown | LessonShown;

/**
 * The kinds this app learns, by name. An item of another kind or policy stays
 * on the device and is left out until an app that knows it starts (KIND-5).
 */
const KINDS: ReadonlyMap<string, AppKind<unknown, ShownContent>> = new Map(
  [concept, quote, lesson].map((kind) => [kind.kind, kind]),
);

/** Whether this app learns the item (KIND-5): it can show it, and Search finds it (SEARCH-1). */
export function learns(item: Pick<ItemRow, "kind" | "policy">): boolean {
  return KINDS.get(item.kind)?.policies.includes(item.policy) ?? false;
}

/**
 * Whether the item comes up in sessions and Today's counts: every item the app
 * learns except reference items, which are only searched (KIND-8). Its cards
 * stay when its policy changes; only this decides whether they are used.
 * Lessons aren't scheduled either: they come in their course's order (CRS-2).
 */
export function schedules(item: Pick<ItemRow, "kind" | "policy">): boolean {
  return learns(item) && item.policy !== "reference" && item.policy !== "study";
}

/**
 * The skill the app learns an item with: `recall` to memorize, `resurface` to
 * resurface, `study` for a lesson (KIND-7).
 */
export function skillOf(item: Pick<ItemRow, "feedId" | "itemId" | "policy">): string {
  if (item.policy === "resurface") return resurfaceSkill(item.feedId, item.itemId);
  if (item.policy === "study") return studySkill(item.feedId, item.itemId);
  return recallSkill(item.feedId, item.itemId);
}

/** The content of a concept, or null when the item isn't one or its content is broken. */
export function conceptContent(item: Pick<ItemRow, "kind" | "content">): ConceptContent | null {
  return item.kind === concept.kind ? concept.read(item.content) : null;
}

/** The content of a quote, or null when the item isn't one or its content is broken. */
export function quoteContent(item: Pick<ItemRow, "kind" | "content">): QuoteContent | null {
  return item.kind === quote.kind ? quote.read(item.content) : null;
}

/** The content of a lesson, or null when the item isn't one or its content is broken. */
export function lessonContent(item: Pick<ItemRow, "kind" | "content">): LessonContent | null {
  return item.kind === lesson.kind ? lesson.read(item.content) : null;
}

/** The item's kind with its content, or null for a kind the app doesn't know or broken content. */
function read(item: Pick<ItemRow, "kind" | "content">) {
  const kind = KINDS.get(item.kind);
  const content = kind?.read(item.content) ?? null;
  return kind && content !== null ? { kind, content } : null;
}

/** The item's line in Search and the changes view, such as a concept's term; null if it can't be read. */
export function headline(item: Pick<ItemRow, "kind" | "content">): string | null {
  const found = read(item);
  return found ? found.kind.headline(found.content) : null;
}

/** What the item shows under its headline, as on its card; null if it can't be read. */
export function shownContent(item: Pick<ItemRow, "kind" | "content">): ShownContent | null {
  const found = read(item);
  return found ? found.kind.shown(found.content) : null;
}

/** What Search sorts by and searches (search.md, "What is searched"); null if it can't be read. */
export function searchable(
  item: Pick<ItemRow, "kind" | "content">,
): { name: string; text: string[] } | null {
  const found = read(item);
  return found ? found.kind.searchable(found.content) : null;
}

/** Whether a field of the kind holds Markdown (FEED-8). */
export function isMarkdownField(kind: string, field: string): boolean {
  return KINDS.get(kind)?.markdownFields.includes(field) ?? false;
}
