import { useState } from "react";
import { SEARCH_PAGE } from "@/lib/search";
import { type BrowseState, browseRows, filterSourceRows, listableItems } from "@/lib/source-items";
import { ALL_BROWSE_KINDS, BROWSE_FIXTURE, wordRow } from "@/lib/source-items.sample";
import { SourceItemsCard } from "./source-items-card";

export default { title: "Components / Source items" };

const items = listableItems(ALL_BROWSE_KINDS).items;
const noop = () => {};
const LARGE = browseRows(
  Array.from({ length: 6250 }, (_, i) => wordRow(i)),
  new Map(),
).rows.map((row, i) => ({ ...row, state: "known" as const, marked: i % 5 === 1 }));

function Story({
  state,
  text: initial = "",
  quotes = false,
  many = false,
  marked = false,
  selected = 0,
}: {
  state: BrowseState;
  text?: string;
  quotes?: boolean;
  many?: boolean;
  /** The command was marked Never ask again (SRC-31). */
  marked?: boolean;
  selected?: number;
}) {
  const [text, setText] = useState(initial);
  const [chosen, setChosen] = useState(state);
  const [limit, setLimit] = useState(SEARCH_PAGE);
  const data = browseRows(
    quotes
      ? items.filter(({ kind }) => kind === "quote")
      : many
        ? Array.from({ length: 60 }, (_, i) => wordRow(i))
        : items,
    new Map(),
  );
  const rows = data.rows.map((row) => {
    if (row.item.itemId === "concept") return { ...row, state: "learning" as const };
    if (row.item.itemId === "command") return { ...row, state: "known" as const, marked };
    return row;
  });
  return (
    <div className="max-w-lg">
      <SourceItemsCard
        kind="list"
        text={text}
        state={chosen}
        counts={
          quotes
            ? null
            : many
              ? { ...data.counts, neverAsked: 0, all: rows.length }
              : {
                  all: rows.length,
                  notStarted: 1,
                  learning: 1,
                  known: 1,
                  neverAsked: marked ? 1 : 0,
                }
        }
        rows={filterSourceRows(rows, BROWSE_FIXTURE, text, chosen)}
        limit={limit}
        onText={(value) => {
          setText(value);
          setLimit(SEARCH_PAGE);
        }}
        onState={(value) => {
          setChosen(value);
          setLimit(SEARCH_PAGE);
        }}
        onMore={() => setLimit((previous) => previous + SEARCH_PAGE)}
        onOpen={noop}
        onSelect={quotes ? undefined : noop}
        selected={selected}
      />
    </div>
  );
}

export const All = () => <Story state="all" />;
export const NotStarted = () => <Story state="notStarted" />;
export const Learning = () => <Story state="learning" />;
export const Known = () => <Story state="known" />;
/** An item is marked: a fifth choice, and its row says so (SRC-29, SRC-31). */
export const WithMarked = () => <Story state="known" marked />;
/** The largest source (FEED-3): five choices and the longest count still fit (SRC-31, SRC-32). */
export const LargeNumbers = () => (
  <div className="max-w-lg">
    <SourceItemsCard
      kind="list"
      text=""
      state="known"
      counts={{ all: 10_000, notStarted: 1500, learning: 2250, known: 6250, neverAsked: 1250 }}
      rows={LARGE}
      limit={3}
      onText={noop}
      onState={noop}
      onMore={noop}
      onOpen={noop}
      onSelect={noop}
      selected={1250}
    />
  </div>
);
export const NeverAsked = () => <Story state="neverAsked" marked />;
/** Some items are still selected (SRC-43). */
export const WithSelection = () => <Story state="all" many selected={23} />;
export const Filtered = () => <Story state="all" text="GRUNDL" />;
export const NothingMatches = () => <Story state="all" text="unknown" />;
export const NothingInStateMatches = () => <Story state="learning" text="unknown" />;
export const EmptyState = () => <Story state="known" many />;
export const Quotes = () => <Story state="all" quotes />;
export const NoQuotesMatch = () => <Story state="all" text="unknown" quotes />;
export const Paged = () => <Story state="all" many />;
export const Unsupported = () => <SourceItemsCard kind="unsupported" />;
