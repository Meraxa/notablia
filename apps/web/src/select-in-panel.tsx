import { type ComponentProps, useCallback, useMemo, useRef, useState } from "react";
import { headline, vocabContent } from "@/kinds";
import type { ItemRow } from "@/lib/db";
import { type Learned, lossOf, markItems, startItemsOver } from "@/lib/item-actions";
import {
  type Change,
  changedBy,
  NOTHING,
  type Selection,
  summary,
  toggled,
  withAll,
} from "@/lib/selection";
import type { BrowseCounts, BrowseRow } from "@/lib/source-items";
import { syncAfterAnswer } from "@/lib/sync";
import { SelectItemsScreen } from "@/screens/select-items";

type ListProps = Pick<
  ComponentProps<typeof SelectItemsScreen>,
  "source" | "text" | "state" | "limit" | "onText" | "onState" | "onMore" | "onBack"
>;

type SelectInPanelProps = ListProps & {
  /** The source's items to memorize (SRC-41), and those that match the filter. */
  rows: readonly BrowseRow[];
  matches: readonly BrowseRow[];
  counts: BrowseCounts;
  learned: Learned;
  selected: Selection;
  onSelect: (selected: Selection) => void;
};

/** What the last action did, until an item is selected or the list is left (SRC-46). */
type Done = {
  change: Change;
  items: readonly ItemRow[];
  /** What was selected, which **Undo** brings back. */
  before: Selection;
};

/** The name in the line of an action on a single item, in its language (SCH-28). */
function nameOf([item, ...others]: readonly ItemRow[]) {
  const text = item && others.length === 0 ? headline(item) : null;
  return item && text !== null ? { text, lang: vocabContent(item)?.language } : null;
}

/** Selects items of a source, and marks them, takes them back or starts them over (SRC-41 to SRC-46). */
export function SelectInPanel({
  rows,
  matches,
  counts,
  learned,
  selected,
  onSelect,
  ...list
}: SelectInPanelProps) {
  const own = useMemo(() => summary(selected, rows, matches), [selected, rows, matches]);
  const [saving, setSaving] = useState<number | null>(null);
  const [done, setDone] = useState<Done | null>(null);
  const [failed, setFailed] = useState(false);
  const [asking, setAsking] = useState(false);
  const last = useRef<string | null>(null);
  const writing = useRef(false);

  const select = (next: Selection) => {
    setDone(null);
    setFailed(false);
    onSelect(next);
  };
  const toggle = useRef<(id: string, shift: boolean) => void>(() => {});
  toggle.current = (id, shift) => {
    const shown = matches.slice(0, list.limit).map(({ item }) => item.itemId);
    select(toggled(selected, id, shown, shift ? last.current : null));
    last.current = id;
  };
  const onToggle = useCallback((id: string, shift: boolean) => toggle.current(id, shift), []);

  /** Stores a change of items in one step (DEV-21); a failed one leaves everything as it was. */
  async function store(change: Change, items: readonly ItemRow[], after: () => void) {
    if (writing.current || items.length === 0) return;
    writing.current = true;
    setFailed(false);
    setSaving(items.length);
    try {
      if (change === "reset") await startItemsOver(items, new Date());
      else await markItems(items, change, new Date());
      // Not at once: thousands of events going up would hold up the list (DEV-16).
      syncAfterAnswer();
      after();
    } catch {
      setFailed(true);
    } finally {
      writing.current = false;
      setSaving(null);
    }
  }

  const act = (change: Change) => {
    const items = changedBy(change, own.rows);
    void store(change, items, () => {
      onSelect(NOTHING);
      last.current = null;
      setDone({ change, items, before: selected });
    });
  };
  const undo = ({ change, items, before }: Done) =>
    void store(change === "mark" ? "unmark" : "mark", items, () => {
      setDone(null);
      onSelect(before);
    });

  return (
    <SelectItemsScreen
      {...list}
      counts={counts}
      rows={matches}
      selected={selected}
      hidden={own.hidden}
      all={own.all}
      selection={
        saving !== null
          ? { kind: "saving", count: saving }
          : done
            ? {
                kind: "done",
                change: done.change,
                count: done.items.length,
                name: nameOf(done.items),
                onUndo: done.change === "reset" ? null : () => undo(done),
              }
            : own.rows.length > 0
              ? {
                  kind: "selected",
                  count: own.rows.length,
                  marked: own.marked,
                  startable: own.startable,
                }
              : { kind: "none" }
      }
      failed={failed}
      onChange={(change) => (change === "reset" ? setAsking(true) : act(change))}
      asking={
        asking
          ? lossOf(
              own.rows.map(({ item }) => item),
              learned,
            )
          : null
      }
      onAskingChange={setAsking}
      onStartOver={() => act("reset")}
      onToggle={onToggle}
      onSelectAll={() => select(withAll(selected, matches))}
      onClear={() => select(NOTHING)}
    />
  );
}
