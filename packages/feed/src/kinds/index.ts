// Every kind notablia learns (KIND-2). docs/architecture/item-kinds.md
import { type ConceptItem, concept } from "./concept.ts";
import type { Kind } from "./kind.ts";
import { type LessonItem, lesson } from "./lesson.ts";
import { type QuoteItem, quote } from "./quote.ts";
import { type VocabItem, vocab } from "./vocab.ts";

export type { ConceptContent, ConceptItem } from "./concept.ts";
export type { JsonSchema, Kind } from "./kind.ts";
export {
  isPracticeStep,
  isTextStep,
  type LessonContent,
  type LessonItem,
  type LessonStep,
  type OtherStep,
  type PracticeStep,
  STEP_TYPES,
  type TextStep,
} from "./lesson.ts";
export type { QuoteContent, QuoteItem, QuoteWork } from "./quote.ts";
export type { VocabContent, VocabItem } from "./vocab.ts";

/** An item notablia can learn. */
export type LearnableItem = ConceptItem | VocabItem | QuoteItem | LessonItem;

/** The kinds, in the order the published schema lists them. */
export const KINDS: readonly Kind[] = [concept, vocab, quote, lesson] as unknown as readonly Kind[];

/**
 * The reader: goes up whenever notablia learns a new kind or policy, so feeds
 * read before are read again (DATA-5). 1 learned concepts, 2 adds quotes,
 * 3 adds reference concepts, 4 adds lessons, 5 adds words.
 */
export const READER = 5;

export function kindOf(kind: string): Kind | undefined {
  return KINDS.find((k) => k.kind === kind);
}

/** Whether notablia learns an item of this kind with this policy (FEED-5). */
export function isLearnable(item: { kind: string; policy: string }): boolean {
  return kindOf(item.kind)?.policies.includes(item.policy) ?? false;
}
