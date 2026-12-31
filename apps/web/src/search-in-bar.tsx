import { useLiveQuery } from "dexie-react-hooks";
import { type RefObject, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { type ResultView, SearchBox, type SearchList } from "@/components/search-box";
import { filesOf, headline, type ShownContent, shownContent } from "@/kinds";
import { deviceDb, type HistoryRow } from "@/lib/db";
import { markItems } from "@/lib/item-actions";
import { statusLines } from "@/lib/item-status-text";
import { usePicture } from "@/lib/pictures";
import {
  browse,
  type ItemStatus,
  type PolicyFilter,
  readHistory,
  readProgress,
  recordOpened,
  SEARCH_OPEN_DELAY,
  SEARCH_PAGE,
  type SearchEntry,
  search,
  searchIndex,
  statusOf,
  wordsOf,
} from "@/lib/search";
import { clipOf, usePlaying, useSoundPlayer } from "@/lib/sound";
import { deviceTimeZone } from "@/lib/start";
import { syncAfterAnswer } from "@/lib/sync";

/** What Search keeps while it is closed (SEARCH-15). */
export interface SearchState {
  query: string;
  filter: PolicyFilter;
  /** The chosen result; null for the first one. */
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

/**
 * Whether a lesson can be opened: a finished one to read again, or the next
 * one while its source isn't paused (CRS-2, CRS-11, CRS-19).
 */
function opens(status: Extract<ItemStatus, { policy: "study" }>): boolean {
  const { state } = status.lesson;
  return state === "finished" || state === "updated" || (state === "next" && !status.paused);
}

/** A result's headline and content, from its kind. */
function shown(entry: SearchEntry): { headline: string; content: ShownContent } | null {
  const line = headline(entry.item);
  const content = shownContent(entry.item);
  return line !== null && content !== null ? { headline: line, content } : null;
}

type SearchInBarProps = {
  /** Kept by the app while the page is gone, such as during a session (SEARCH-15). */
  kept: RefObject<SearchState>;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onAddSource: () => void;
  /** Opens a lesson full-screen (SEARCH-11, CRS-11). */
  onOpenLesson: (feedId: string, itemId: string) => void;
};

/**
 * Search in the bar at the top: the items on the device, searched as the user
 * types (docs/architecture/search.md). They are read once the field is used.
 * Opening a result records it in the history (SEARCH-12) and changes nothing
 * else (SEARCH-14).
 */
export function SearchInBar({
  kept,
  open,
  onOpenChange,
  onAddSource,
  onOpenLesson,
}: SearchInBarProps) {
  const [state, setState] = useState(kept.current);
  const [used, setUsed] = useState(false);
  const data = useLiveQuery(async () => {
    if (!used) return undefined;
    const db = deviceDb();
    const [sources, items] = await Promise.all([
      db.sources.orderBy("addedAt").toArray(),
      db.items.toArray(),
    ]);
    // Built again whenever a download changes the items (search.md, "Storage").
    return { hasSources: sources.length > 0, index: searchIndex(sources, items) };
  }, [used]);
  const progress = useLiveQuery(() => (used ? readProgress() : undefined), [used]);
  // The Lessons filter shows only while the user has a course (SEARCH-4).
  const courses = (progress?.lessons.size ?? 0) > 0;
  const filter = courses || state.filter !== "study" ? state.filter : "all";

  // The history is read when its list appears, and stays as it was while the
  // list is on screen, so opening an item doesn't move it (SEARCH-12).
  const browsing = open && wordsOf(state.query).length === 0 && filter === "all";
  const [history, setHistory] = useState<HistoryRow[] | null>(null);
  useEffect(() => {
    if (browsing) void readHistory().then(setHistory);
  }, [browsing]);

  const listed = useMemo(() => {
    if (!data) return null;
    if (wordsOf(state.query).length > 0) {
      const entries = search(data.index, state.query, filter);
      return { list: { kind: "results", total: entries.length } as SearchList, entries };
    }
    if (filter === "all" && history === null) return null;
    const found = browse(data.index, filter, history ?? []);
    const list: SearchList =
      found.kind === "policy" && filter !== "all"
        ? { kind: "policy", policy: filter, total: found.entries.length }
        : { kind: found.kind === "recent" ? "recent" : "first" };
    return { list, entries: found.entries };
  }, [data, state.query, filter, history]);

  const chosen =
    listed?.entries.find((entry) => entry.key === state.openKey) ?? listed?.entries[0] ?? null;
  const playing = usePlaying();
  const play = useSoundPlayer(open ? (chosen?.key ?? null) : null);
  const picture = usePicture((open && chosen && filesOf(chosen.item).pictures[0]) || null);
  const looking = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(looking.current), []);

  const now = new Date();
  const timeZone = deviceTimeZone();
  const results: ResultView[] =
    open && progress && listed
      ? listed.entries.slice(0, state.shown).flatMap((entry) => {
          const view = shown(entry);
          if (!view) return [];
          const status = statusOf(entry.item, progress, now, timeZone);
          const { feedId, itemId } = entry.item;
          const marked = "marked" in status;
          return [
            {
              key: entry.key,
              source: entry.source,
              policy: entry.item.policy as ResultView["policy"],
              status: statusLines(status, entry.item),
              url: entry.item.url,
              onOpenLesson:
                !marked && status.policy === "study" && opens(status)
                  ? () => onOpenLesson(feedId, itemId)
                  : null,
              marking:
                marked || entry.item.policy === "memorize"
                  ? {
                      marked,
                      onMark: async (kind) => {
                        await markItems([entry.item], kind, new Date());
                        syncAfterAnswer();
                      },
                    }
                  : null,
              onPlay: view.content.kind === "vocab" ? play(view.content.word) : null,
              clip: view.content.kind === "quote" ? clipOf(view.content.clip, play, playing) : null,
              ...(entry.key === chosen?.key && { picture }),
              ...view,
            },
          ];
        })
      : [];

  const change = (next: Partial<SearchState>) => {
    clearTimeout(looking.current);
    kept.current = { ...state, ...next };
    setState(kept.current);
  };
  const openOrClose = useCallback(
    (next: boolean) => {
      if (next) setUsed(true);
      else clearTimeout(looking.current);
      onOpenChange(next);
    },
    [onOpenChange],
  );

  return (
    <SearchBox
      open={open}
      onOpenChange={openOrClose}
      hasSources={data?.hasSources ?? true}
      onAddSource={() => {
        openOrClose(false);
        onAddSource();
      }}
      query={state.query}
      onQueryChange={(query) => change({ query, openKey: null, shown: SEARCH_PAGE })}
      filter={filter}
      courses={courses}
      onFilterChange={(filter) => change({ filter, openKey: null, shown: SEARCH_PAGE })}
      list={progress ? (listed?.list ?? null) : null}
      results={results}
      more={(listed?.entries.length ?? 0) > state.shown}
      onShowMore={() => change({ shown: state.shown + SEARCH_PAGE })}
      chosen={chosen?.key ?? null}
      onChoose={(key, opened) => {
        change({ openKey: key });
        const entry = listed?.entries.find((candidate) => candidate.key === key);
        if (!entry) return;
        const record = () => void recordOpened(entry.item, new Date());
        if (opened) record();
        else looking.current = setTimeout(record, SEARCH_OPEN_DELAY);
      }}
    />
  );
}
