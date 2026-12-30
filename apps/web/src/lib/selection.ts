import type { ItemRow } from "./db";
import type { BrowseRow } from "./source-items";

// Several items of a source at once (docs/architecture/sources.md, "Select
// several items"). A selection holds item IDs, not rows (SRC-43).

export type Selection = ReadonlySet<string>;
export const NOTHING: Selection = new Set();

/** What an action does to every selected item it can change (SRC-45). */
export type Change = "mark" | "unmark" | "reset";

/**
 * Selects a row or takes it out (SRC-42). With `from`, the row changed last,
 * every row between the two gets the same; if that one isn't shown any more,
 * only this one does.
 */
export function toggled(
  selected: Selection,
  id: string,
  shown: readonly string[],
  from: string | null,
): Selection {
  const next = new Set(selected);
  const at = shown.indexOf(id);
  const start = from === null ? -1 : shown.indexOf(from);
  const range = start === -1 ? [id] : shown.slice(Math.min(at, start), Math.max(at, start) + 1);
  const on = !selected.has(id);
  for (const own of range) {
    if (on) next.add(own);
    else next.delete(own);
  }
  return next;
}

/** Adds every match, also those whose rows aren't shown (SRC-44). */
export function withAll(selected: Selection, matches: readonly BrowseRow[]): Selection {
  const next = new Set(selected);
  for (const { item } of matches) next.add(item.itemId);
  return next;
}

/** What is selected, as the actions need it: of the items there are, whatever the filter says. */
export interface Selected {
  rows: readonly BrowseRow[];
  /** Selected items that don't match the filter (SRC-43). */
  hidden: number;
  /** Whether every match is selected (SRC-44). */
  all: boolean;
  marked: number;
  startable: number;
}

export function summary(
  selected: Selection,
  rows: readonly BrowseRow[],
  matches: readonly BrowseRow[],
): Selected {
  const own = selected.size === 0 ? [] : rows.filter(({ item }) => selected.has(item.itemId));
  const matching = own.length === 0 ? 0 : count(matches, ({ item }) => selected.has(item.itemId));
  return {
    rows: own,
    hidden: own.length - matching,
    all: matching === matches.length,
    marked: count(own, ({ marked }) => marked),
    startable: count(own, ({ startable }) => startable),
  };
}

function count(rows: readonly BrowseRow[], is: (row: BrowseRow) => boolean): number {
  let found = 0;
  for (const row of rows) if (is(row)) found++;
  return found;
}

/** The selected items that an action changes; the others stay as they are (SRC-45). */
export function changedBy(change: Change, rows: readonly BrowseRow[]): ItemRow[] {
  const changes = ({ marked, startable }: BrowseRow) =>
    change === "mark" ? !marked : change === "unmark" ? marked : startable;
  return rows.flatMap((row) => (changes(row) ? [row.item] : []));
}

/**
 * Where the focus belongs once the row `id` has left the list: the row that
 * took its place, or the last one before it (SRC-46).
 */
export function placeOf(
  id: string,
  before: readonly string[],
  shown: readonly string[],
): string | null {
  if (shown.includes(id)) return id;
  const at = before.indexOf(id);
  if (at === -1) return null;
  const here = new Set(shown);
  return (
    before.slice(at + 1).find((other) => here.has(other)) ??
    before.slice(0, at).findLast((other) => here.has(other)) ??
    null
  );
}
