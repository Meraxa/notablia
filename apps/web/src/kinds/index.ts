// Only the kinds: the package's index also loads the feed check, whose schema
// compiler needs eval, which the app's CSP forbids (APP-9).
import { kindOf } from "@notablia/feed/kinds";
import { firstDirection } from "@notablia/scheduler";
import { type ItemRow, skillId } from "@/lib/db";
import { type CommandShown, command } from "./command";
import { type ComparisonShown, comparison } from "./comparison";
import { type ConceptShown, concept } from "./concept";
import { type DiagramShown, diagram } from "./diagram";
import type { ItemImage, UsedFiles } from "./files";
import type { AppKind } from "./kind";
import {
  type LessonContent,
  type LessonShown,
  type LessonStep,
  type LessonText,
  lesson,
} from "./lesson";
import { type ListShown, list } from "./list";
import { type QuoteContent, type QuoteShown, quote } from "./quote";
import { type VocabContent, type VocabShown, vocab } from "./vocab";

// The kinds this version of the app learns, each in its own folder (KIND-5).
// docs/architecture/item-kinds.md, "The kind definition" and "Rules". Adding
// a kind adds its folder and one entry in KINDS.

export type {
  ItemImage,
  LessonContent,
  LessonStep,
  LessonText,
  QuoteContent,
  UsedFiles,
  VocabContent,
};

/** What an item from notes shows under its headline: a concept, a command, a list, a comparison or a diagram. */
export type NoteShown = ConceptShown | CommandShown | ListShown | ComparisonShown | DiagramShown;

/** What an item shows under its headline, as on its card: in Search and the changes view. */
export type ShownContent = NoteShown | QuoteShown | LessonShown | VocabShown;

/**
 * The kinds this app learns, by name. An item of another kind or policy stays
 * on the device and is left out until an app that knows it starts (KIND-5).
 */
const KINDS: ReadonlyMap<string, AppKind<unknown, ShownContent>> = new Map(
  [concept, command, list, comparison, diagram, vocab, quote, lesson].map((kind) => [
    kind.kind,
    kind,
  ]),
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
 * The IDs of the skills an item is learned through, in its kind's order
 * (KIND-7): one for most kinds, two for a word (VOC-1). Whatever its policy
 * is now, since its cards stay when the policy changes (KIND-8); `schedules`
 * says whether they are used. None for a kind the app doesn't know.
 */
export function skillsOf(item: Pick<ItemRow, "feedId" | "itemId" | "kind">): string[] {
  const names = kindOf(item.kind)?.skills ?? [];
  return names.map((name) => skillId(item.feedId, item.itemId, name));
}

/** The skill a lesson practises an item with: a word's first direction (VOC-5), or its only skill. */
export function firstSkillOf(
  item: Pick<ItemRow, "feedId" | "itemId" | "kind">,
): string | undefined {
  if (item.kind !== vocab.kind) return skillsOf(item)[0];
  return skillId(item.feedId, item.itemId, firstDirection(item.feedId, item.itemId));
}

/** Whether the content is that of an item from notes, which one card shows (EX-3). */
export function isNote(content: ShownContent): content is NoteShown {
  return content.kind !== "vocab" && content.kind !== "quote" && content.kind !== "lesson";
}

/** An item from notes, by its headline and what its card adds, or null when it isn't one or is broken. */
export function noteOf(
  item: Pick<ItemRow, "kind" | "content">,
): { headline: string; content: NoteShown } | null {
  const found = read(item);
  if (!found) return null;
  const content = found.kind.shown(found.content);
  return isNote(content) ? { headline: found.kind.headline(found.content), content } : null;
}

/** The content of a word, or null when the item isn't one or its content is broken. */
export function vocabContent(item: Pick<ItemRow, "kind" | "content">): VocabContent | null {
  return item.kind === vocab.kind ? vocab.read(item.content) : null;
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

const NO_FILES: UsedFiles = { sounds: [], pictures: [] };

/** The files the item uses (MEDIA-10); none for a kind the app doesn't know or broken content. */
export function filesOf(item: Pick<ItemRow, "kind" | "content">): UsedFiles {
  const found = read(item);
  return found?.kind.files?.(found.content) ?? NO_FILES;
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
