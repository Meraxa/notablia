import { type Card, type ItemState, type ItemStates, itemState } from "@notablia/scheduler";
import { learns, skillsOf } from "@/kinds";
import { gatingLessons, readLessonEvents } from "./courses";
import { type DeviceDb, deviceDb, type ItemRow, type SourceRow } from "./db";
import { lastShown, matches, type Progress, searchTerms, wordsOf } from "./search";

export type BrowseState = ItemState | "all";
export type SourceItems = { items: ItemRow[]; unsupported: boolean };
export type BrowseRow = { item: ItemRow; state: ItemState | null };

/** The accepted items of this source in feed order (SRC-28), of all those on the device. */
export function sourceItems(feedId: string, items: readonly ItemRow[]): ItemRow[] {
  return items.filter((item) => item.feedId === feedId).sort((a, b) => a.position - b.position);
}

export function listableItems(items: readonly ItemRow[]): SourceItems {
  const result: SourceItems = { items: [], unsupported: false };
  for (const item of items) {
    if (!learns(item)) result.unsupported = true;
    else if (item.policy !== "study") result.items.push(item);
  }
  return result;
}

export function browseRows(
  items: readonly ItemRow[],
  cards: ReadonlyMap<string, Card>,
  marked?: ReadonlySet<string>,
) {
  const counts: ItemStates = { notStarted: 0, learning: 0, known: 0 };
  const rows: BrowseRow[] = items.map((item) => {
    const state = item.policy === "memorize" ? itemState(skillsOf(item), cards, marked) : null;
    if (state !== null) counts[state]++;
    return { item, state };
  });
  const hasStates = counts.notStarted + counts.learning + counts.known > 0;
  return { rows, counts, hasStates };
}

type SourceIdentity = Pick<SourceRow, "feedId" | "title">;

export function prepareSourceWords(source: SourceIdentity, items: readonly ItemRow[]) {
  for (const item of items) searchTerms(source, item);
}

export function filterSourceRows(
  rows: readonly BrowseRow[],
  source: SourceIdentity,
  text: string,
  state: BrowseState,
): readonly BrowseRow[] {
  const query = wordsOf(text);
  if (query.length === 0 && state === "all") return rows;
  return rows.filter(({ item, state: own }) => {
    if (state !== "all" && own !== state) return false;
    if (query.length === 0) return true;
    const terms = searchTerms(source, item);
    return terms !== null && matches(query, terms.words);
  });
}

/** Keep a nonmatching item between its current neighbors, without adding it to the list (SRC-37). */
export function browsePlace(item: ItemRow, matches: readonly BrowseRow[]) {
  const nextAt = matches.findIndex(({ item: match }) => match.position >= item.position);
  const at = nextAt === -1 ? matches.length : nextAt;
  const included = matches[at]?.item.itemId === item.itemId;
  return {
    number: at + 1,
    total: matches.length + (included ? 0 : 1),
    previous: matches[at - 1]?.item,
    next: matches[at + (included ? 1 : 0)]?.item,
  };
}

/** The detail needs just its quote's feedback and the gates from its own course. */
export async function readBrowseStatus(
  item: ItemRow,
  items: readonly ItemRow[],
  { cards, marked }: Pick<Progress, "cards" | "marked">,
  db: DeviceDb = deviceDb(),
): Promise<Progress> {
  const course =
    item.policy !== "reference" && items.some((candidate) => candidate.policy === "study");
  const skill = item.policy === "resurface" ? skillsOf(item)[0] : undefined;
  const [feedback, source, lessons] = await Promise.all([
    skill ? db.resurfaceEvents.where("skillId").equals(skill).toArray() : [],
    course ? db.sources.get(item.feedId) : undefined,
    course ? readLessonEvents(db, item.feedId) : undefined,
  ]);
  return {
    cards,
    ...(marked && { marked }),
    lastShown: lastShown(feedback),
    gates: source && lessons ? gatingLessons([source], items, lessons.studies) : new Map(),
    lessons: new Map(),
  };
}
