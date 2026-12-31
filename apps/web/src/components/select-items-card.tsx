import { memo } from "react";
import { Card } from "@/components/card";
import { List, ListRowCheckbox } from "@/components/list";
import { ListControls, MatchCount, matchText, rowDetail } from "@/components/source-items-card";
import { Text } from "@/components/text";
import { Button } from "@/components/ui/button";
import { headline, vocabContent } from "@/kinds";
import type { Selection } from "@/lib/selection";
import type { BrowseCounts, BrowseRow, BrowseState } from "@/lib/source-items";
import { messages } from "@/messages/en";

export const selectRowId = (id: string) => `select-item-${id}`;

type SelectItemsCardProps = {
  text: string;
  state: BrowseState;
  counts: BrowseCounts;
  /** All matches; the first `limit` of them show. */
  rows: readonly BrowseRow[];
  limit: number;
  selected: Selection;
  /** Selected items that don't match the filter (SRC-43). */
  hidden: number;
  /** Every match is selected. */
  all: boolean;
  /** A change is being stored: rows and buttons do nothing (SRC-46). */
  busy: boolean;
  onText: (text: string) => void;
  onState: (state: BrowseState) => void;
  onMore: () => void;
  /** A row was changed; `shift` takes the rows since the last one along (SRC-42). Stays the same function. */
  onToggle: (id: string, shift: boolean) => void;
  onSelectAll: () => void;
  onClear: () => void;
};

/** One row. It is drawn again only when it changes itself, so a selection stays fast in a long list. */
const Row = memo(function Row({
  row,
  checked,
  busy,
  onToggle,
}: {
  row: BrowseRow;
  checked: boolean;
  busy: boolean;
  onToggle: (id: string, shift: boolean) => void;
}) {
  const { item } = row;
  const title = headline(item);
  if (title === null) return null;
  const word = vocabContent(item);
  return (
    <ListRowCheckbox
      id={selectRowId(item.itemId)}
      title={title}
      {...(word && {
        titleLang: word.language,
        description: <span lang={word.translationLanguage}>{word.translation}</span>,
      })}
      detail={rowDetail(row)}
      checked={checked}
      busy={busy}
      onToggle={(shift) => onToggle(item.itemId, shift)}
    />
  );
});

/** The list of **Select items** (SRC-41 to SRC-44): the filter, what matches, and its rows to select. */
export function SelectItemsCard({
  text,
  state,
  counts,
  rows,
  limit,
  selected,
  hidden,
  all,
  busy,
  onText,
  onState,
  onMore,
  onToggle,
  onSelectAll,
  onClear,
}: SelectItemsCardProps) {
  const m = messages.selectItems;
  return (
    <Card>
      <ListControls text={text} state={state} counts={counts} onText={onText} onState={onState} />
      <MatchCount text={matchText(rows, text, state)}>
        <div className="flex flex-wrap gap-2 lg:shrink-0">
          {selected.size > 0 ? (
            <Button
              key="clear"
              variant="quiet"
              aria-disabled={busy || undefined}
              onClick={() => {
                if (!busy) onClear();
              }}
            >
              {m.clear}
            </Button>
          ) : (
            // Holds its room, so that selecting the first item moves no row.
            <Button key="room" variant="quiet" className="invisible" disabled aria-hidden="true">
              {m.clear}
            </Button>
          )}
          {rows.length > 0 && (
            <Button
              aria-disabled={busy || all || undefined}
              onClick={() => {
                if (!busy && !all) onSelectAll();
              }}
            >
              {m.selectAll(rows.length)}
            </Button>
          )}
        </div>
      </MatchCount>
      <div role="status" className={hidden > 0 ? undefined : "sr-only"}>
        {hidden > 0 && (
          <Text tone="muted" size="sm">
            {m.hidden(hidden)}
          </Text>
        )}
      </div>
      {rows.length > 0 && (
        <List>
          {rows.slice(0, limit).map((row) => (
            <Row
              key={row.item.itemId}
              row={row}
              checked={selected.has(row.item.itemId)}
              busy={busy}
              onToggle={onToggle}
            />
          ))}
        </List>
      )}
      {rows.length > limit && <Button onClick={onMore}>{messages.search.showMore}</Button>}
    </Card>
  );
}
