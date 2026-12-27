import { isDirection } from "@notablia/scheduler";
import { useLiveQuery } from "dexie-react-hooks";
import { useEffect, useMemo, useState } from "react";
import type { StatusLine } from "@/components/search-result";
import { filesOf, headline, type ShownContent, shownContent, vocabContent } from "@/kinds";
import { deviceDb, type HistoryRow } from "@/lib/db";
import { usePicture } from "@/lib/pictures";
import {
  browse,
  type ItemStatus,
  type PolicyFilter,
  readHistory,
  readProgress,
  recordOpened,
  SEARCH_PAGE,
  type SearchEntry,
  type SkillStatus,
  search,
  searchIndex,
  statusOf,
  wordsOf,
} from "@/lib/search";
import { useWordPlayer } from "@/lib/sound";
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

function skillText(status: SkillStatus): string {
  const m = messages.search.status;
  if (status.state === "new") return m.new;
  if (status.state === "due") return m.due;
  return m.later(status.next);
}

/** An item's status, one line, or one for each direction of a word (SEARCH-13). */
function statusLines(status: ItemStatus, entry: SearchEntry): StatusLine[] {
  const m = messages.search.status;
  const line = (text: string) => [{ id: "item", text }];
  if ("gatedBy" in status) return line(m.gated(status.gatedBy));
  switch (status.policy) {
    case "study":
      return line(
        m.lesson(status.lesson.number, status.total, messages.lessons.states[status.lesson.state]),
      );
    case "reference":
      return line(m.reference);
    case "resurface":
      return line(status.daysAgo === null ? m.notBack : m.cameBack(status.daysAgo));
    case "memorize": {
      const word = vocabContent(entry.item);
      return status.skills.map((skill) => {
        const id = skill.skillId;
        const name = id.slice(id.lastIndexOf("/") + 1);
        const text = skillText(skill);
        return word && isDirection(name)
          ? { id, text: m.direction(messages.word.direction(name, word), text) }
          : { id, text };
      });
    }
  }
}

/**
 * Whether a lesson can be opened: a finished one to read again, or the next
 * one while its source isn't paused (CRS-2, CRS-11, CRS-19).
 */
function opens(status: ItemStatus & { policy: "study" }): boolean {
  const { state } = status.lesson;
  return state === "finished" || state === "updated" || (state === "next" && !status.paused);
}

/** A result's headline and content, from its kind. */
function shown(entry: SearchEntry): { headline: string; content: ShownContent } | null {
  const line = headline(entry.item);
  const content = shownContent(entry.item);
  return line !== null && content !== null ? { headline: line, content } : null;
}

type SearchTabProps = {
  state: SearchState;
  onStateChange: (state: SearchState) => void;
  onAddSource: () => void;
  /** Opens a lesson full-screen (SEARCH-11, CRS-11). */
  onOpenLesson: (feedId: string, itemId: string) => void;
};

/**
 * The Search destination: the items on the device, searched as the user types
 * (docs/architecture/search.md). Opening a result records it in the history
 * (SEARCH-12) and changes nothing else (SEARCH-14).
 */
export function SearchTab({ state, onStateChange, onAddSource, onOpenLesson }: SearchTabProps) {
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
  const play = useWordPlayer(state.openKey);
  // The Lessons filter shows only while the user has a course (SEARCH-4).
  const courses = (progress?.lessons.size ?? 0) > 0;
  const filter = courses || state.filter !== "study" ? state.filter : "all";

  // The history is read when its list appears, and stays as it was while the
  // list is on screen, so opening an item doesn't move it (SEARCH-12).
  const browsing = wordsOf(state.query).length === 0 && filter === "all";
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

  const opened = listed?.entries.find((entry) => entry.key === state.openKey);
  const picture = usePicture((opened && filesOf(opened.item).pictures[0]) ?? null);

  if (!data || !progress || !listed) return null;

  const now = new Date();
  const timeZone = deviceTimeZone();
  const results: ResultView[] = listed.entries.slice(0, state.shown).flatMap((entry) => {
    const view = shown(entry);
    if (!view) return [];
    const status = statusOf(entry.item, progress, now, timeZone);
    const { feedId, itemId } = entry.item;
    return [
      {
        key: entry.key,
        source: entry.source,
        policy: entry.item.policy as ResultView["policy"],
        status: statusLines(status, entry),
        url: entry.item.url,
        onOpenLesson:
          status.policy === "study" && opens(status) ? () => onOpenLesson(feedId, itemId) : null,
        onPlay: view.content.kind === "vocab" ? play(view.content.word) : null,
        ...(entry.key === state.openKey && { picture }),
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
      filter={filter}
      courses={courses}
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
