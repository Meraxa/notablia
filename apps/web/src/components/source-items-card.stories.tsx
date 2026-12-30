import { useState } from "react";
import { SEARCH_PAGE } from "@/lib/search";
import { type BrowseState, browseRows, filterSourceRows, listableItems } from "@/lib/source-items";
import { ALL_BROWSE_KINDS, BROWSE_FIXTURE, wordRow } from "@/lib/source-items.sample";
import { SourceItemsCard } from "./source-items-card";

export default { title: "Components / Source items" };

const items = listableItems(ALL_BROWSE_KINDS).items;
const noop = () => {};

function Story({
  state,
  text: initial = "",
  quotes = false,
  many = false,
}: {
  state: BrowseState;
  text?: string;
  quotes?: boolean;
  many?: boolean;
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
    if (row.item.itemId === "command") return { ...row, state: "known" as const };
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
              ? { ...data.counts, all: rows.length }
              : { all: rows.length, notStarted: 1, learning: 1, known: 1 }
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
      />
    </div>
  );
}

export const All = () => <Story state="all" />;
export const NotStarted = () => <Story state="notStarted" />;
export const Learning = () => <Story state="learning" />;
export const Known = () => <Story state="known" />;
export const Filtered = () => <Story state="all" text="GRUNDL" />;
export const NothingMatches = () => <Story state="all" text="unknown" />;
export const NothingInStateMatches = () => <Story state="learning" text="unknown" />;
export const EmptyState = () => <Story state="known" many />;
export const Quotes = () => <Story state="all" quotes />;
export const NoQuotesMatch = () => <Story state="all" text="unknown" quotes />;
export const Paged = () => <Story state="all" many />;
export const Unsupported = () => <SourceItemsCard kind="unsupported" />;
