import { useLiveQuery } from "dexie-react-hooks";
import { useEffect, useMemo, useState } from "react";
import type { ResultContent } from "@/components/search-result";
import { deviceDb, type HistoryRow } from "@/lib/db";
import { conceptContent, quoteContent } from "@/lib/kinds";
import { markdownText } from "@/lib/markdown";
import {
  browse,
  type ItemStatus,
  type PolicyFilter,
  readHistory,
  readProgress,
  recordOpened,
  SEARCH_PAGE,
  type SearchEntry,
  search,
  searchIndex,
  statusOf,
  wordsOf,
} from "@/lib/search";
import { deviceTimeZone } from "@/lib/start";
import { messages } from "@/messages/en";
import { type ResultView, Search, type SearchList } from "@/screens/search";

/** What Search keeps while the user moves between destinations (SEARCH-15). */
export interface SearchState {
  query: string;
  filter: PolicyFilter;
  openKey: string | null;
  /** How many results the list shows (SEARCH-7). */
  shown: number;
}

export const INITIAL_SEARCH: SearchState = {
  query: "",
  filter: "all",
  openKey: null,
  shown: SEARCH_PAGE,
};

function statusText(status: ItemStatus): string {
  const m = messages.search.status;
  switch (status.policy) {
    case "reference":
      return m.reference;
    case "resurface":
      return status.daysAgo === null ? m.notBack : m.cameBack(status.daysAgo);
    case "memorize":
      if (status.state === "new") return m.new;
      if (status.state === "due") return m.due;
      return m.later(status.next);
  }
}

/** A result's headline and content, from its kind. */
function shown(entry: SearchEntry): { headline: string; content: ResultContent } | null {
  const concept = conceptContent(entry.item);
  if (concept) return { headline: concept.term, content: { kind: "concept", body: concept.body } };
  const quote = quoteContent(entry.item);
  return quote
    ? { headline: markdownText(quote.text), content: { kind: "quote", ...quote } }
    : null;
}

type SearchTabProps = {
  state: SearchState;
  onStateChange: (state: SearchState) => void;
  onAddSource: () => void;
};

/**
 * The Search destination: the items on the device, searched as the user types
 * (docs/architecture/search.md). Opening a result records it in the history
 * (SEARCH-12) and changes nothing else (SEARCH-14).
 */
export function SearchTab({ state, onStateChange, onAddSource }: SearchTabProps) {
  const data = useLiveQuery(async () => {
    const db = deviceDb();
    const [sources, items] = await Promise.all([
      db.sources.orderBy("addedAt").toArray(),
      db.items.toArray(),
    ]);
    // Built again whenever a download changes the items (search.md, "Storage").
    return { hasSources: sources.length > 0, index: searchIndex(sources, items) };
  }, []);
  const progress = useLiveQuery(() => readProgress(), []);

  // The history is read when its list appears, and stays as it was while the
  // list is on screen, so opening an item doesn't move it (SEARCH-12).
  const browsing = wordsOf(state.query).length === 0 && state.filter === "all";
  const [history, setHistory] = useState<HistoryRow[] | null>(null);
  useEffect(() => {
    if (browsing) void readHistory().then(setHistory);
  }, [browsing]);

  const listed = useMemo(() => {
    if (!data) return null;
    if (wordsOf(state.query).length > 0) {
      const entries = search(data.index, state.query, state.filter);
      return { list: { kind: "results", total: entries.length } as SearchList, entries };
    }
    if (state.filter === "all" && history === null) return null;
    const found = browse(data.index, state.filter, history ?? []);
    const list: SearchList =
      found.kind === "policy" && state.filter !== "all"
        ? { kind: "policy", policy: state.filter, total: found.entries.length }
        : { kind: found.kind === "recent" ? "recent" : "first" };
    return { list, entries: found.entries };
  }, [data, state.query, state.filter, history]);

  if (!data || !progress || !listed) return null;

  const now = new Date();
  const timeZone = deviceTimeZone();
  const results: ResultView[] = listed.entries.slice(0, state.shown).flatMap((entry) => {
    const view = shown(entry);
    if (!view) return [];
    return [
      {
        key: entry.key,
        source: entry.source,
        policy: entry.item.policy as ResultView["policy"],
        status: statusText(statusOf(entry.item, progress, now, timeZone)),
        url: entry.item.url,
        ...view,
      },
    ];
  });

  const change = (next: Partial<SearchState>) => onStateChange({ ...state, ...next });

  return (
    <Search
      hasSources={data.hasSources}
      onAddSource={onAddSource}
      query={state.query}
      onQueryChange={(query) => change({ query, shown: SEARCH_PAGE })}
      filter={state.filter}
      onFilterChange={(filter) => change({ filter, shown: SEARCH_PAGE })}
      list={listed.list}
      results={results}
      more={listed.entries.length > state.shown}
      onShowMore={() => change({ shown: state.shown + SEARCH_PAGE })}
      openKey={state.openKey}
      onOpenChange={(key, open) => {
        change({ openKey: open ? key : null });
        const entry = open ? listed.entries.find((e) => e.key === key) : undefined;
        if (entry) void recordOpened(entry.item, new Date());
      }}
    />
  );
}
