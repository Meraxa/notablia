// Comparing two versions of a source, and finding big changes.
// docs/architecture/content-updates.md, "Comparing versions" and "Big changes"
import { kindOf } from "./kinds/index.ts";

/**
 * An item of a stored version: its shared fields and the content its kind
 * stores (KIND-3, KIND-4). The backend and the device both hold items so.
 */
export interface VersionItem {
  id: string;
  kind: string;
  policy: string;
  revision: string;
  content: Readonly<Record<string, unknown>>;
}

/** One content field that differs, with its old and new value; a missing field is `undefined`. */
export interface FieldChange {
  field: string;
  before: unknown;
  after: unknown;
}

/** An item in both versions with a different revision or policy (UPD-5). */
export interface ChangedItem {
  before: VersionItem;
  after: VersionItem;
  /** The content fields that differ, in the kind's order (UPD-8, KIND-9). */
  fields: FieldChange[];
  /** The old and new policy, when the policy changed (UPD-8). */
  policy?: { before: string; after: string };
}

/** What a newer version brings, compared with the accepted copy (UPD-5). */
export interface Comparison {
  /** Items only in the newer version, in its order. */
  added: VersionItem[];
  /** Items in both whose revision or policy differs, in the newer version's order. */
  changed: ChangedItem[];
  /** Items only in the accepted copy, in its order. */
  removed: VersionItem[];
}

/**
 * Compares the accepted copy with a newer version, by item ID (UPD-5). Items
 * with the same revision and policy are unchanged and left out.
 */
export function compareVersions(
  accepted: Iterable<VersionItem>,
  newest: Iterable<VersionItem>,
): Comparison {
  const before = new Map<string, VersionItem>();
  for (const item of accepted) before.set(item.id, item);
  const seen = new Set<string>();
  const added: VersionItem[] = [];
  const changed: ChangedItem[] = [];
  for (const after of newest) {
    seen.add(after.id);
    const old = before.get(after.id);
    if (!old) {
      added.push(after);
    } else if (old.revision !== after.revision || old.policy !== after.policy) {
      changed.push(describeChange(old, after));
    }
  }
  const removed = [...before.values()].filter((item) => !seen.has(item.id));
  return { added, changed, removed };
}

/**
 * Whether a newer version holds nothing to review: no new, changed or removed
 * item. Such a version is accepted without asking (UPD-6).
 */
export function isSilent(comparison: Comparison): boolean {
  return (
    comparison.added.length === 0 &&
    comparison.changed.length === 0 &&
    comparison.removed.length === 0
  );
}

function describeChange(before: VersionItem, after: VersionItem): ChangedItem {
  const fields: FieldChange[] = [];
  if (before.revision !== after.revision) {
    for (const field of fieldOrder(before, after)) {
      const old = before.content[field];
      const now = after.content[field];
      if (!sameValue(old, now)) fields.push({ field, before: old, after: now });
    }
  }
  const change: ChangedItem = { before, after, fields };
  if (before.policy !== after.policy)
    change.policy = { before: before.policy, after: after.policy };
  return change;
}

/**
 * The content fields to compare: the newer kind's fields in its order, then
 * any the older kind has besides, then fields of a kind this reader doesn't
 * know, in the order they come (KIND-9).
 */
function fieldOrder(before: VersionItem, after: VersionItem): string[] {
  const order: string[] = [];
  const add = (field: string) => {
    if (!order.includes(field)) order.push(field);
  };
  for (const item of [after, before]) {
    for (const field of Object.keys(kindOf(item.kind)?.fields ?? {})) add(field);
  }
  for (const item of [after, before]) {
    for (const field of Object.keys(item.content)) add(field);
  }
  return order;
}

function sameValue(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (typeof a !== "object" || typeof b !== "object" || a === null || b === null) return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  const aKeys = Object.keys(a);
  const bKeys = Object.keys(b);
  if (aKeys.length !== bKeys.length) return false;
  const bRecord = b as Record<string, unknown>;
  return aKeys.every(
    (key) =>
      Object.hasOwn(bRecord, key) && sameValue((a as Record<string, unknown>)[key], bRecord[key]),
  );
}

// Big changes (UPD-9)

/** Below this share of words kept, a change is a big change. */
export const BIG_CHANGE_BELOW = 0.5;

/** The policies whose skills have cards, and so progress to start over. */
const POLICIES_WITH_CARDS: readonly string[] = ["memorize"];

/**
 * The words of an item's tested fields (KIND-9), in order, those of a list's
 * entries and a comparison's statements included: lowercased, with link and
 * image targets, Markdown syntax and punctuation removed.
 */
export function testedWords(item: VersionItem): string[] {
  const tested = kindOf(item.kind)?.tested ?? [];
  return tested.flatMap((field) => textsOf(item.content[field]).flatMap(words));
}

/** Every text in a field's value, in an order that doesn't depend on how it was stored. */
function textsOf(value: unknown): string[] {
  if (typeof value === "string") return [value];
  if (Array.isArray(value)) return value.flatMap(textsOf);
  if (typeof value !== "object" || value === null) return [];
  const fields = value as Record<string, unknown>;
  return Object.keys(fields)
    .sort()
    .flatMap((field) => textsOf(fields[field]));
}

function words(text: string): string[] {
  return (
    text
      .normalize("NFC")
      // The address of a link or image, [text](url) or ![alt](src), isn't text the learner reads.
      .replace(/\]\([^)]*\)/g, "] ")
      .replace(/<[a-z][a-z0-9+.-]*:[^>\s]*>/gi, " ")
      .toLowerCase()
      .split(/[^\p{L}\p{N}]+/u)
      .filter((word) => word.length > 0)
  );
}

/**
 * How much of a text two word sequences share: twice the length of their
 * longest common subsequence, divided by their lengths together. 1 for two
 * empty sequences, 0 when nothing is shared (UPD-9).
 */
export function wordSimilarity(before: readonly string[], after: readonly string[]): number {
  const total = before.length + after.length;
  if (total === 0) return 1;
  return (2 * commonSubsequence(before, after)) / total;
}

function commonSubsequence(a: readonly string[], b: readonly string[]): number {
  // Edits are usually local: what both start and end with is common anyway,
  // and leaves a much smaller table for the rest.
  let start = 0;
  while (start < a.length && start < b.length && a[start] === b[start]) start++;
  let end = 0;
  while (
    end < a.length - start &&
    end < b.length - start &&
    a[a.length - 1 - end] === b[b.length - 1 - end]
  ) {
    end++;
  }
  const restA = a.slice(start, a.length - end);
  const restB = b.slice(start, b.length - end);
  if (restA.length === 0 || restB.length === 0) return start + end;

  let previous = new Uint32Array(restB.length + 1);
  let current = new Uint32Array(restB.length + 1);
  for (const wordA of restA) {
    for (let j = 1; j <= restB.length; j++) {
      current[j] =
        wordA === restB[j - 1]
          ? (previous[j - 1] as number) + 1
          : Math.max(previous[j] as number, current[j - 1] as number);
    }
    [previous, current] = [current, previous];
  }
  return start + end + (previous[restB.length] as number);
}

/**
 * Whether a changed item is a big change (UPD-9): the user has a card for one
 * of its skills, it is still learned with cards, and its tested fields keep
 * less than half of their words. A policy change alone is never one.
 */
export function isBigChange(change: ChangedItem, hasCard: boolean): boolean {
  if (!hasCard || !POLICIES_WITH_CARDS.includes(change.after.policy)) return false;
  if (change.fields.length === 0) return false;
  return wordSimilarity(testedWords(change.before), testedWords(change.after)) < BIG_CHANGE_BELOW;
}
