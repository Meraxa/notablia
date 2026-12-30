import { type ComponentProps, type RefObject, useEffect, useLayoutEffect, useRef } from "react";
import { Screen } from "@/components/screen";
import { SelectItemsCard, selectRowId } from "@/components/select-items-card";
import { mainChange, SelectionBar } from "@/components/selection-bar";
import { StartOverDialog } from "@/components/start-over-dialog";
import { Text } from "@/components/text";
import type { Loss } from "@/lib/item-actions";
import { type Change, placeOf } from "@/lib/selection";
import { messages } from "@/messages/en";
import { useMarkKey } from "./answer-keys";

type SelectItemsScreenProps = Omit<ComponentProps<typeof SelectItemsCard>, "busy"> & {
  /** The source's title. */
  source: string;
  selection: ComponentProps<typeof SelectionBar>["state"];
  failed: boolean;
  onChange: (change: Change) => void;
  /** What **Start over** would take away, while it asks; null otherwise (SCH-33). */
  asking: Loss | null;
  onAskingChange: (open: boolean) => void;
  onStartOver: () => void;
  onBack: () => void;
};

/**
 * Keeps the focus in a list whose rows and buttons come and go (SRC-46): on
 * the row it was on last, on the one that took its place, or in **Filter**.
 * The returned function puts it on the first row of the next page (SRC-39).
 */
function useListFocus(frame: RefObject<HTMLDivElement | null>, shown: readonly string[]) {
  const row = useRef<string | null>(null);
  const focused = useRef<Element | null>(null);
  const before = useRef(shown);
  const next = useRef<string | null>(null);
  useEffect(() => {
    const track = ({ target }: FocusEvent) => {
      // The menu and the question open elsewhere, and give the focus back.
      if (!(target instanceof Element) || !frame.current?.contains(target)) return;
      focused.current = target;
      const prefix = selectRowId("");
      if (target.id.startsWith(prefix)) row.current = target.id.slice(prefix.length);
    };
    document.addEventListener("focusin", track);
    return () => document.removeEventListener("focusin", track);
  }, [frame]);
  useLayoutEffect(() => {
    const find = (id: string | null) =>
      id === null ? null : document.getElementById(selectRowId(id));
    if (row.current !== null && before.current !== shown) {
      row.current = placeOf(row.current, before.current, shown);
    }
    before.current = shown;
    if (next.current !== null) {
      find(next.current)?.focus();
      next.current = null;
    } else if (
      focused.current &&
      !focused.current.isConnected &&
      document.activeElement === document.body
    ) {
      (find(row.current) ?? frame.current?.querySelector("input"))?.focus();
    }
  });
  return (id: string | null) => {
    next.current = id;
  };
}

/**
 * **Select items** in a source's panel (SRC-41 to SRC-46): the list to select
 * in, below a top line with what is selected and what can be done with it.
 */
export function SelectItemsScreen({
  source,
  selection,
  failed,
  onChange,
  asking,
  onAskingChange,
  onStartOver,
  onBack,
  onMore,
  ...list
}: SelectItemsScreenProps) {
  const frame = useRef<HTMLDivElement>(null);
  const ids = list.rows.slice(0, list.limit).map(({ item }) => item.itemId);
  const showFrom = useListFocus(frame, ids);
  const busy = selection.kind === "saving";
  useMarkKey(
    busy || asking !== null,
    selection.kind === "selected" ? () => onChange(mainChange(selection)) : undefined,
  );
  return (
    <div ref={frame}>
      <Screen
        title={messages.selectItems.title}
        titleHidden={selection.kind !== "none"}
        onBack={onBack}
        bar={<SelectionBar state={selection} failed={failed} onChange={onChange} />}
      >
        <Text tone="muted" size="sm">
          {source}
        </Text>
        <SelectItemsCard
          {...list}
          busy={busy}
          onMore={() => {
            showFrom(list.rows[list.limit]?.item.itemId ?? null);
            onMore();
          }}
        />
        {asking && (
          <StartOverDialog
            open
            onOpenChange={onAskingChange}
            title={messages.startOver.title(asking)}
            text={messages.startOver.text(asking)}
            onStartOver={onStartOver}
          />
        )}
      </Screen>
    </div>
  );
}
