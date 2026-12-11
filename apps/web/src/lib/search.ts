import {
  type Card,
  isDue,
  learningDay,
  type NextReview,
  nextReview,
  type ResurfaceEvent,
} from "@notablia/scheduler";
import {
  type DeviceDb,
  deviceDb,
  type HistoryRow,
  type ItemRow,
  recallSkill,
  type SourceRow,
} from "./db";
import { conceptContent, learns, quoteContent, skillOf } from "./kinds";
import { markdownText } from "./markdown";

// Search over the items on the device (docs/architecture/search.md).

/** The policy filter (SEARCH-4). */
export type PolicyFilter = "all" | "memorize" | "resurface" | "reference";

/** How many results a list shows at first, and how many more **Show more** adds (SEARCH-7). */
export const SEARCH_PAGE = 50;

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

/** The name and the searchable text of an item, from its kind; null for content the app can't read. */
function searchable(item: ItemRow): { name: string; text: string[] } | null {
  const concept = conceptContent(item);
  if (concept) return { name: concept.term, text: [concept.term, markdownText(concept.body)] };
  const quote = quoteContent(item);
  if (!quote) return null;
  const { title, author } = quote.work;
  return {
    name: title,
    text: [
      markdownText(quote.text),
      title,
      author ?? "",
      quote.note ? markdownText(quote.note) : "",
    ],
  };
}

export function entryKey(feedId: string, itemId: string): string {
  return `${feedId}/${itemId}`;
}

/** Every item the app learns, of the sources on the device, ready to search (SEARCH-1). */
export function searchIndex(
  sources: readonly SourceRow[],
  items: readonly ItemRow[],
): SearchEntry[] {
  const titles = new Map(sources.map((source) => [source.feedId, source.title]));
  return items.flatMap((item) => {
    const source = titles.get(item.feedId);
    const found = source !== undefined && learns(item) ? searchable(item) : null;
    if (source === undefined || !found) return [];
    return [
      {
        key: entryKey(item.feedId, item.itemId),
        item,
        source,
        name: found.name,
        nameWords: wordsOf(found.name),
        words: [...new Set(wordsOf([...found.text, source].join(" ")))],
      },
    ];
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
function matches(query: readonly string[], words: readonly string[]): boolean {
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

/** An opened item's one line of status (SEARCH-13). */
export type ItemStatus =
  | { policy: "memorize"; state: "new" }
  | { policy: "memorize"; state: "due" }
  | { policy: "memorize"; state: "later"; next: NextReview }
  | { policy: "resurface"; daysAgo: number | null }
  | { policy: "reference" };

/** What the status lines are read from: the cards, and each quote's last time shown. */
export interface Progress {
  cards: ReadonlyMap<string, Card>;
  lastShown: ReadonlyMap<string, Date>;
}

export async function readProgress(db: DeviceDb = deviceDb()): Promise<Progress> {
  const [cards, events] = await Promise.all([db.cards.toArray(), db.resurfaceEvents.toArray()]);
  return { cards: new Map(cards.map((card) => [card.cardId, card])), lastShown: lastShown(events) };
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
  item: Pick<ItemRow, "feedId" | "itemId" | "policy">,
  progress: Progress,
  now: Date,
  timeZone: string,
): ItemStatus {
  if (item.policy === "reference") return { policy: "reference" };
  if (item.policy === "resurface") {
    const shown = progress.lastShown.get(skillOf(item));
    if (!shown) return { policy: "resurface", daysAgo: null };
    const days =
      (Date.parse(learningDay(now, timeZone)) - Date.parse(learningDay(shown, timeZone))) / DAY;
    return { policy: "resurface", daysAgo: Math.max(0, Math.round(days)) };
  }
  const card = progress.cards.get(recallSkill(item.feedId, item.itemId));
  if (!card || card.scheduleStatus === "new") return { policy: "memorize", state: "new" };
  if (isDue(card, now, timeZone)) return { policy: "memorize", state: "due" };
  return { policy: "memorize", state: "later", next: nextReview(card.dueAt, now, timeZone) };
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
