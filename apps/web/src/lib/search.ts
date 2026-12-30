import {
  type Card,
  isDue,
  isItemMarked,
  learningDay,
  type NextReview,
  nextReview,
  type ResurfaceEvent,
} from "@notablia/scheduler";
import { learns, searchable, skillsOf } from "@/kinds";
import { coursesOf, type DeviceLesson, gatingLessons, readLessonEvents } from "./courses";
import { type DeviceDb, deviceDb, type HistoryRow, type ItemRow, type SourceRow } from "./db";
import { recordMarks } from "./device-data";
import { readMarked } from "./marks";

// Search over the items on the device (docs/architecture/search.md).

/** The policy filter (SEARCH-4). */
export type PolicyFilter = "all" | "study" | "memorize" | "resurface" | "reference";

/** How many results a list shows at first, and how many more **Show more** adds (SEARCH-7). */
export const SEARCH_PAGE = 50;

/** Time spent on an item reached by stepping before recording it (SEARCH-12, SRC-38). */
export const SEARCH_OPEN_DELAY = 1000;

/** How many recently opened items the device keeps (SEARCH-12). */
export const HISTORY_SIZE = 10;

/** An item as Search sees it. */
export interface SearchEntry {
  /** `<feed ID>/<item ID>`. */
  key: string;
  item: ItemRow;
  /** The source's title. */
  source: string;
  /** What results are sorted by: a concept's term, a quote's work title ("What is searched"). */
  name: string;
  nameWords: readonly string[];
  /** The words of the searchable text, folded (SEARCH-2), each once. */
  words: readonly string[];
}

/** Case and accents removed (SEARCH-2). */
export function fold(text: string): string {
  return text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
}

/** The folded words of a text, split at everything that isn't a letter or a digit (SEARCH-3). */
export function wordsOf(text: string): string[] {
  return fold(text)
    .split(/[^\p{L}\p{N}]+/u)
    .filter((word) => word.length > 0);
}

export function entryKey(feedId: string, itemId: string): string {
  return `${feedId}/${itemId}`;
}

type SearchTerms = Pick<SearchEntry, "name" | "nameWords" | "words">;
type SearchSource = Pick<SourceRow, "feedId" | "title">;

type CachedTerms = { revision: string; kind: string; policy: string; terms: SearchTerms | null };
const termsBySource = new Map<string, { title: string; entries: Map<string, CachedTerms> }>();

/** In-memory terms shared by Search and Items, independent of progress and feed order. */
export function searchTerms(source: SearchSource, item: ItemRow): SearchTerms | null {
  let cache = termsBySource.get(source.feedId);
  if (!cache || cache.title !== source.title) {
    cache = { title: source.title, entries: new Map() };
    termsBySource.set(source.feedId, cache);
  }
  const { itemId, revision, kind, policy } = item;
  const cached = cache.entries.get(itemId);
  if (cached?.revision === revision && cached.kind === kind && cached.policy === policy) {
    return cached.terms;
  }
  const found = learns(item) ? searchable(item) : null;
  const terms = found && {
    name: found.name,
    nameWords: wordsOf(found.name),
    words: [...new Set(wordsOf([...found.text, source.title].join(" ")))],
  };
  cache.entries.set(itemId, { revision, kind, policy, terms });
  return terms;
}

/** Every item the app learns, of the sources on the device, ready to search (SEARCH-1). */
export function searchIndex(
  sources: readonly SearchSource[],
  items: readonly ItemRow[],
): SearchEntry[] {
  const byFeed = new Map(sources.map((source) => [source.feedId, source]));
  return items.flatMap((item) => {
    const source = byFeed.get(item.feedId);
    const terms = source && searchTerms(source, item);
    return source && terms
      ? [{ ...terms, key: entryKey(item.feedId, item.itemId), item, source: source.title }]
      : [];
  });
}

const collator = new Intl.Collator("en", { sensitivity: "base" });

/** By name, then by feed and item ID (SEARCH-5). */
export function byName(a: SearchEntry, b: SearchEntry): number {
  return (
    collator.compare(a.name, b.name) ||
    collator.compare(a.item.feedId, b.item.feedId) ||
    collator.compare(a.item.itemId, b.item.itemId)
  );
}

/** Whether each query word starts a word of `words` (SEARCH-3). */
export function matches(query: readonly string[], words: readonly string[]): boolean {
  return query.every((q) => words.some((word) => word.startsWith(q)));
}

function filtered(index: readonly SearchEntry[], filter: PolicyFilter): SearchEntry[] {
  return filter === "all" ? [...index] : index.filter((entry) => entry.item.policy === filter);
}

/**
 * The results of a query (SEARCH-3 to SEARCH-5): the items whose name matches
 * the whole query first, then the other matches, each group by name. An empty
 * query matches every item.
 */
export function search(
  index: readonly SearchEntry[],
  query: string,
  filter: PolicyFilter,
): SearchEntry[] {
  const words = wordsOf(query);
  const found = filtered(index, filter).filter((entry) => matches(words, entry.words));
  if (words.length === 0) return found.sort(byName);
  const named = found.filter((entry) => matches(words, entry.nameWords)).sort(byName);
  const rest = found.filter((entry) => !matches(words, entry.nameWords)).sort(byName);
  return [...named, ...rest];
}

/** What Search shows before a query (SEARCH-8, SEARCH-9). */
export type Browse =
  /** The recently opened items, newest first. */
  | { kind: "recent"; entries: SearchEntry[] }
  /** Nothing opened yet: a hint, and the reference items by name. */
  | { kind: "first"; entries: SearchEntry[] }
  /** A policy chosen: its items by name. */
  | { kind: "policy"; entries: SearchEntry[] };

export function browse(
  index: readonly SearchEntry[],
  filter: PolicyFilter,
  history: readonly HistoryRow[],
): Browse {
  if (filter !== "all") return { kind: "policy", entries: search(index, "", filter) };
  const byKey = new Map(index.map((entry) => [entry.key, entry]));
  const recent = history.flatMap((row) => byKey.get(entryKey(row.feedId, row.itemId)) ?? []);
  if (recent.length > 0) return { kind: "recent", entries: recent };
  return { kind: "first", entries: search(index, "", "reference") };
}

/** Where one skill of an item to memorize stands (SEARCH-13). */
export type SkillStatus =
  | { skillId: string; state: "new" }
  | { skillId: string; state: "due" }
  | { skillId: string; state: "later"; next: NextReview };

/** An opened item's status (SEARCH-13). */
export type ItemStatus =
  /** One entry for each skill, two for a word (VOC-1). */
  | { policy: "memorize"; skills: SkillStatus[] }
  | { marked: true }
  | { policy: "resurface"; daysAgo: number | null }
  | { policy: "reference" }
  /** A lesson: its number in its course and its state (CRS-2, CRS-12). */
  | { policy: "study"; lesson: DeviceLesson; total: number; paused: boolean }
  /** An item waiting for the lesson with this title (CRS-4). */
  | { policy: "memorize" | "resurface"; gatedBy: string };

/**
 * What the status lines are read from: the cards, each quote's last time
 * shown, the courses' lessons by entry key, and the gated skills with their
 * lesson's title.
 */
export interface Progress {
  cards: ReadonlyMap<string, Card>;
  lastShown: ReadonlyMap<string, Date>;
  lessons: ReadonlyMap<string, { lesson: DeviceLesson; total: number; paused: boolean }>;
  gates: ReadonlyMap<string, string>;
  marked?: ReadonlySet<string>;
}

export async function readProgress(
  now: Date = new Date(),
  db: DeviceDb = deviceDb(),
): Promise<Progress> {
  const [cards, events, sources, items, { studies }, marked] = await Promise.all([
    db.cards.toArray(),
    db.resurfaceEvents.toArray(),
    db.sources.toArray(),
    db.items.toArray(),
    readLessonEvents(db),
    readMarked(db),
  ]);
  const lessons = new Map<string, { lesson: DeviceLesson; total: number; paused: boolean }>();
  for (const course of coursesOf(sources, items, studies, now)) {
    for (const lesson of course.lessons) {
      lessons.set(entryKey(lesson.feedId, lesson.itemId), {
        lesson,
        total: course.lessons.length,
        paused: course.paused,
      });
    }
  }
  return {
    cards: new Map(cards.map((card) => [card.cardId, card])),
    lastShown: lastShown(events),
    lessons,
    gates: gatingLessons(sources, items, studies),
    marked,
  };
}

/** Each quote's last time shown, by skill ID. */
export function lastShown(events: readonly ResurfaceEvent[]): Map<string, Date> {
  const last = new Map<string, Date>();
  for (const event of events) {
    const seen = last.get(event.skillId);
    if (!seen || seen < event.shownAt) last.set(event.skillId, event.shownAt);
  }
  return last;
}

const DAY = 24 * 60 * 60 * 1000;

export function statusOf(
  item: Pick<ItemRow, "feedId" | "itemId" | "kind" | "policy">,
  progress: Progress,
  now: Date,
  timeZone: string,
): ItemStatus {
  const skillIds = skillsOf(item);
  if (isItemMarked(skillIds, progress.marked)) return { marked: true };
  if (item.policy === "reference") return { policy: "reference" };
  if (item.policy === "study") {
    const found = progress.lessons.get(entryKey(item.feedId, item.itemId));
    if (found) return { policy: "study", ...found };
  }
  // A lesson gates every skill of an item it practises (VOC-5).
  const gatedBy = skillIds[0] && progress.gates.get(skillIds[0]);
  if (gatedBy !== undefined && (item.policy === "memorize" || item.policy === "resurface")) {
    return { policy: item.policy, gatedBy };
  }
  if (item.policy === "resurface") {
    const shown = skillIds[0] && progress.lastShown.get(skillIds[0]);
    if (!shown) return { policy: "resurface", daysAgo: null };
    const days =
      (Date.parse(learningDay(now, timeZone)) - Date.parse(learningDay(shown, timeZone))) / DAY;
    return { policy: "resurface", daysAgo: Math.max(0, Math.round(days)) };
  }
  const skills = skillIds.map((skillId): SkillStatus => {
    const card = progress.cards.get(skillId);
    if (!card || card.scheduleStatus === "new") return { skillId, state: "new" };
    if (isDue(card, now, timeZone)) return { skillId, state: "due" };
    return { skillId, state: "later", next: nextReview(card.dueAt, now, timeZone) };
  });
  return { policy: "memorize", skills };
}

/** Takes back every skill of the item (SCH-31, VOC-32). */
export function learnAgain(item: ItemRow, at: Date, db: DeviceDb = deviceDb()) {
  return recordMarks([{ skills: skillsOf(item), revision: item.revision }], "unmark", at, db);
}

/** Records that an item was opened, keeping the 10 most recent, each once (SEARCH-12). */
export async function recordOpened(
  item: Pick<ItemRow, "feedId" | "itemId">,
  at: Date,
  db: DeviceDb = deviceDb(),
): Promise<void> {
  await db.transaction("rw", db.searchHistory, async () => {
    await db.searchHistory.put({ feedId: item.feedId, itemId: item.itemId, openedAt: at });
    const older = await db.searchHistory
      .orderBy("openedAt")
      .reverse()
      .offset(HISTORY_SIZE)
      .primaryKeys();
    await db.searchHistory.bulkDelete(older);
  });
}

/**
 * The recently opened items, newest first. An item no longer on the device
 * drops out of the history (SEARCH-12).
 */
export async function readHistory(db: DeviceDb = deviceDb()): Promise<HistoryRow[]> {
  return db.transaction("rw", db.searchHistory, db.items, db.sources, async () => {
    const rows = await db.searchHistory.orderBy("openedAt").reverse().toArray();
    const keys = rows.map((row) => [row.feedId, row.itemId] as [string, string]);
    const [items, sources] = await Promise.all([
      db.items.bulkGet(keys),
      db.sources.bulkGet(rows.map((row) => row.feedId)),
    ]);
    const gone = keys.filter((_, i) => !items[i] || !sources[i]);
    if (gone.length > 0) await db.searchHistory.bulkDelete(gone);
    return rows.filter((_, i) => items[i] && sources[i]);
  });
}
