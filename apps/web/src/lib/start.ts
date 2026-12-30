import type { FeedCredit } from "@notablia/feed";
import {
  type Card,
  type DayCount,
  dayStart,
  forecast,
  type ItemStates,
  introducedToday,
  itemStates,
  learningDay,
  type NewItem,
  type NextReview,
  nextReview,
  quotesForToday,
  type ResetEvent,
  type ReviewEvent,
  skillsToPlanWith,
  today,
} from "@notablia/scheduler";
import { quoteContent, schedules, skillsOf } from "@/kinds";
import { coursesOf, type DeviceCourse, gatedOn, readLessonEvents, todayCourse } from "./courses";
import {
  type DeviceDb,
  deviceDb,
  type FetchFailure,
  type ItemRow,
  isPaused,
  type LastUpdate,
  type PendingUpdate,
  type SourceRow,
  type WaitingSourceRow,
} from "./db";
import { countBySource, type SourceSort, sortOf } from "./library";
import { readMarked } from "./marks";
import { readSettings } from "./settings";

// What Today, Lessons and Library show, read from the local database (SCH-8, HOME-13, DEV-9).

/** A source as its card in the library and its panel show it (HOME-13, SRC-20 to SRC-25). */
export interface StartSource {
  feedId: string;
  /** The accepted version, which Export saves (HOST-11). */
  versionId: string;
  title: string;
  itemCount: number;
  /** The feed's address, or null for a hosted source (HOST-15). */
  url: string | null;
  /** Where a hosted source comes from (HOST-6, UP-9); null for a feed with an address. */
  origin: SourceRow["origin"];
  /** When it was subscribed, or for one from an agent created; a hosted source says so (HOST-6). */
  addedAt: Date;
  /** When its repository last uploaded it (UP-9); null for every other source. */
  uploadedAt: Date | null;
  author: string | null;
  homepage: string | null;
  description: string | null;
  /** An SPDX license identifier (FEED-14). */
  license: string | null;
  /** The works the source is based on (FEED-15). */
  credits: readonly FeedCredit[] | null;
  /** The source's items by policy, such as { memorize: 13, resurface: 3 } (SRC-6). */
  policyCounts: Readonly<Record<string, number>>;
  autoUpdate: boolean;
  /** When the pause ends, `PAUSED_INDEFINITELY` until the user resumes, or null (SRC-20). */
  pausedUntil: Date | null;
  /** Whether it is paused now (SRC-21). */
  paused: boolean;
  lastUpdate: LastUpdate | null;
  failure: FetchFailure | null;
  /** The update waiting for it, or null (UPD-7). */
  update: PendingUpdate | null;
  /** A course's finished and all lessons (CRS-18); null for a source without lessons. */
  lessons: { finished: number; total: number } | null;
  /** What it mostly is (HOME-14). */
  sort: SourceSort;
  /** Its memorize items by how far they are (STAT-11); null without any. */
  states: ItemStates | null;
  /** How many of today's cards and quotes come from it (HOME-8). */
  today: number;
}

/** The sources as the home page shows them, with their items counted by policy, kind and state. */
export function startSources(
  sources: readonly SourceRow[],
  items: readonly ItemRow[],
  now: Date,
  courses: readonly DeviceCourse[] = [],
  cards: readonly Card[] = [],
  /** The skills of today's cards and quotes. */
  waiting: Iterable<string> = [],
  marked?: ReadonlySet<string>,
): StartSource[] {
  const lessons = new Map(
    courses.map((course) => [
      course.feedId,
      { finished: course.finished, total: course.lessons.length },
    ]),
  );
  const counts = new Map<string, Record<string, number>>();
  const kinds = new Map<string, Record<string, number>>();
  // Each memorize item's skills: an item counts once (STAT-10).
  const memorized = new Map<string, string[][]>();
  const add = (to: Map<string, Record<string, number>>, feedId: string, name: string) => {
    const own = to.get(feedId) ?? {};
    own[name] = (own[name] ?? 0) + 1;
    to.set(feedId, own);
  };
  for (const item of items) {
    add(counts, item.feedId, item.policy);
    add(kinds, item.feedId, item.kind);
    if (!schedules(item) || item.policy !== "memorize") continue;
    const own = memorized.get(item.feedId);
    if (own) own.push(skillsOf(item));
    else memorized.set(item.feedId, [skillsOf(item)]);
  }
  const cardOf = new Map(cards.map((card) => [card.cardId, card]));
  const today = countBySource(waiting);
  return sources.map((source) => ({
    feedId: source.feedId,
    versionId: source.versionId,
    title: source.title,
    itemCount: source.itemCount,
    url: source.url,
    origin: source.origin,
    addedAt: source.addedAt,
    uploadedAt: source.uploadedAt,
    author: source.author,
    homepage: source.homepage,
    description: source.description,
    license: source.license,
    credits: source.credits,
    policyCounts: counts.get(source.feedId) ?? {},
    autoUpdate: source.autoUpdate,
    pausedUntil: source.pausedUntil,
    paused: isPaused(source, now),
    lastUpdate: source.lastUpdate,
    failure: source.failure,
    update: source.update,
    lessons: lessons.get(source.feedId) ?? null,
    sort: sortOf(kinds.get(source.feedId) ?? {}),
    states: memorized.has(source.feedId)
      ? itemStates(memorized.get(source.feedId) ?? [], cardOf, marked)
      : null,
    today: today.get(source.feedId) ?? 0,
  }));
}

export interface StartData {
  /** In the order they were added (SCH-6). */
  sources: StartSource[];
  due: number;
  newToday: number;
  /** Today's quotes left (RES-7); null while the user has no quotes. */
  quotes: number | null;
  /** With nothing left today, when the next review comes; null without any. */
  next: NextReview | null;
  /** Every source is paused (SRC-26). */
  allPaused: boolean;
  /** The titles of the sources whose update the Today line names: not put off with Later (UPD-19, UPD-20). */
  updates: string[];
  /** The new sources from agents that wait to be added, newest first (HOST-18). */
  waiting: WaitingSourceRow[];
  /** The sources with lessons, in the order they were added (CRS-1 to CRS-3). */
  courses: DeviceCourse[];
  /** The course shown beside Your cards in Today (CRS-14), or null. */
  course: DeviceCourse | null;
  /** Today's new items are used up (SCH-7, CRS-15). */
  newUsedUp: boolean;
  /** The cards of the 14 days after today, tomorrow first (STAT-8). */
  forecast: DayCount[];
  /** A card or a quote was answered today, so nothing left means done (HOME-9). */
  answeredToday: boolean;
}

/** The device's time zone: learning days start at 4:00 in it (SCH-4). */
export function deviceTimeZone(): string {
  return Intl.DateTimeFormat().resolvedOptions().timeZone;
}

/**
 * The skills of the items to memorize that have no card yet, with their item's
 * place in the order new items are introduced (SCH-6). Items of a source no
 * longer on the device, items this app doesn't learn (KIND-5), reference items
 * (KIND-8), quotes, which come through the daily draw (SCH-7), and items waiting for a
 * lesson (`gated`, CRS-4) are left out.
 */
export function newItemsOf(
  sources: readonly SourceRow[],
  items: readonly ItemRow[],
  cards: readonly Card[],
  gated: ReadonlySet<string> = new Set(),
): NewItem[] {
  const order = new Map(sources.map((source, index) => [source.feedId, index]));
  const rated = new Set(cards.map((card) => card.cardId));
  return items.flatMap((item) => {
    const sourceOrder = order.get(item.feedId);
    if (sourceOrder === undefined || !schedules(item) || item.policy !== "memorize") return [];
    return skillsOf(item)
      .filter((skillId) => !rated.has(skillId) && !gated.has(skillId))
      .map((skillId) => ({ skillId, sourceOrder, position: item.position }));
  });
}

/**
 * The skill IDs of the quotes the app shows, of sources on the device; a
 * quote waiting for a lesson isn't drawn (`gated`, CRS-4).
 */
export function quotesOf(
  sources: readonly SourceRow[],
  items: readonly ItemRow[],
  gated: ReadonlySet<string> = new Set(),
): string[] {
  const present = new Set(sources.map((source) => source.feedId));
  return items.flatMap((item) =>
    present.has(item.feedId) && schedules(item) && quoteContent(item)
      ? skillsOf(item).filter((skillId) => !gated.has(skillId))
      : [],
  );
}

/**
 * The cards Today counts: those of items to memorize on the device. A card
 * whose item became a reference item, or left the device with a new version
 * of its source, is kept but not counted (KIND-8), as a session doesn't show it.
 */
export function scheduledCards(
  sources: readonly SourceRow[],
  items: readonly ItemRow[],
  cards: readonly Card[],
): Card[] {
  const present = new Set(sources.map((source) => source.feedId));
  const memorized = new Set(
    items.flatMap((item) =>
      present.has(item.feedId) && schedules(item) && item.policy === "memorize"
        ? skillsOf(item)
        : [],
    ),
  );
  return cards.filter((card) => memorized.has(card.cardId));
}

/** The sources that aren't paused at `now`: only theirs are learned (SRC-21, SRC-22). */
export function activeSources(sources: readonly SourceRow[], now: Date): SourceRow[] {
  return sources.filter((source) => !isPaused(source, now));
}

/**
 * The review events the plan of a day needs, never the whole log (DEV-17):
 * all of the skills rated since the day started, and of those that say when
 * the new items' turn comes.
 */
export async function readDayEvents(
  newItems: readonly NewItem[],
  now: Date,
  timeZone: string,
  db: DeviceDb = deviceDb(),
  marked?: ReadonlySet<string>,
  /** Earlier ratings are fixed while this day's session is open (SYNC-7). */
  earlier?: Map<string, ReviewEvent[]>,
): Promise<ReviewEvent[]> {
  const start = dayStart(learningDay(now, timeZone), timeZone);
  return db.transaction("r", db.reviews, async () => {
    const ratedToday = await db.reviews.where("ratedAt").aboveOrEqual(start).toArray();
    // Read today's events once, and fetch only older ratings for planning the selected skills.
    const histories = [...skillsToPlanWith(ratedToday, newItems, marked)].map(async (id) => {
      const known = earlier?.get(id);
      if (known) return known;
      const own = (await db.reviews.where("skillId").equals(id).toArray()).filter(
        (event) => event.ratedAt < start,
      );
      earlier?.set(id, own);
      return own;
    });
    return ratedToday.concat(...(await Promise.all(histories)));
  });
}

/**
 * The resets the plan of a day needs: those of the skills whose ratings it
 * reads. Without a rating, a reset changes nothing, and there can be as many
 * as cards (DEV-17).
 */
export async function readResetsOf(
  events: readonly ReviewEvent[],
  db: DeviceDb = deviceDb(),
): Promise<ResetEvent[]> {
  if (events.length === 0) return [];
  const rated = [...new Set(events.map((event) => event.skillId))];
  return db.resetEvents.where("skillId").anyOf(rated).toArray();
}

/**
 * Today's counts (SCH-8) with the user's settings (SET-3) and today's quotes
 * (RES-1 to RES-8), whose draw the account's ID seeds (RES-5). Paused
 * sources count for nothing (SRC-21).
 */
export async function readStart(
  now: Date,
  account: string,
  timeZone: string = deviceTimeZone(),
  db: DeviceDb = deviceDb(),
): Promise<StartData> {
  const [sources, items, cards, feedback, lessonEvents, settings, waiting, marked] =
    await Promise.all([
      db.sources.orderBy("addedAt").toArray(),
      db.items.toArray(),
      db.cards.toArray(),
      db.resurfaceEvents.toArray(),
      readLessonEvents(db),
      readSettings(db),
      db.waitingSources.toArray(),
      readMarked(db),
    ]);
  const { studies } = lessonEvents;
  const active = activeSources(sources, now);
  const gated = gatedOn(sources, items, studies);
  const newItems = newItemsOf(active, items, cards, gated);
  const events = await readDayEvents(newItems, now, timeZone, db, marked);
  const resets = await readResetsOf(events, db);
  const quotes = quotesOf(active, items, gated);
  const left = quotesForToday({
    quotes,
    events: feedback,
    account,
    now,
    timeZone,
    perDay: settings["quotes-per-day"],
  }).left;
  // Without paused sources and items a source no longer holds (STAT-8).
  const scheduled = scheduledCards(active, items, cards);
  const counts = today({
    cards: scheduled,
    newItems,
    events,
    resets,
    marked,
    now,
    timeZone,
    newPerDay: settings["new-per-day"],
    quotesLeft: left.length,
    quoteCount: quotes.length,
  });
  const courses = coursesOf(sources, items, studies, now);
  const start = dayStart(learningDay(now, timeZone), timeZone);
  return {
    sources: startSources(sources, items, now, courses, cards, [...counts.skills, ...left], marked),
    due: counts.due,
    newToday: counts.newToday,
    quotes: quotes.length > 0 ? counts.quotes : null,
    next: counts.nextAt ? nextReview(counts.nextAt, now, timeZone) : null,
    allPaused: sources.length > 0 && active.length === 0,
    updates: sources.flatMap((source) =>
      source.update && source.laterVersionId !== source.update.versionId ? [source.title] : [],
    ),
    waiting: waiting.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime()),
    courses,
    course: todayCourse(sources, items, lessonEvents, now),
    newUsedUp: introducedToday(events, now, timeZone, resets, marked) >= settings["new-per-day"],
    forecast: forecast({ cards: scheduled, marked, now, timeZone }),
    answeredToday:
      events.some((event) => event.ratedAt >= start) ||
      feedback.some((event) => event.givenAt >= start),
  };
}
