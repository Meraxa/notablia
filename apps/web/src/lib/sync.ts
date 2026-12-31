import {
  createScheduler,
  type Feedback,
  type MarkEvent,
  type Rating,
  type ResetEvent,
  type ResurfaceEvent,
  type ReviewEvent,
  replay,
  type Scheduler,
  type StudyEvent,
} from "@notablia/scheduler";
import type { EntityTable } from "dexie";
import { backend } from "./backend";
import {
  currentStart,
  type DeviceDb,
  deviceDb,
  SET_ASIDE,
  type SyncRow,
  type Unsaved,
  WAITING,
} from "./db";
import { bySkill, rebuildCards, type UnsavedReviews, unsavedReviewCount } from "./device-data";
import { syncSources } from "./downloads";
import { noting } from "./failures";
import { addMarks } from "./marks";
import { oneAtATime } from "./one-at-a-time";
import { checkForUpdates } from "./updates";

// Learning events between the device and the account (SYNC-1 to SYNC-14).
// docs/architecture/sync.md.

/** At most this many events go up in one request (SYNC-1). */
export const UPLOAD_BATCH = 500;
/** Events come down in pages of this many (SYNC-5). */
export const FETCH_PAGE = 1000;
/** A sync follows an answer after this long, so a run of answers goes up together (SYNC-8). */
export const AFTER_ANSWER_MS = 3000;
/** While the app is open, it syncs this often (SYNC-8). */
export const EVERY_MS = 5 * 60_000;

/** An event as the account keeps it (data-model.md, "learning_events"). */
export interface AccountEvent {
  number: number;
  id: string;
  kind: string;
  skill_id: string;
  revision: string;
  rating: number | null;
  feedback: string | null;
  shown_at: string;
  answered_at: string;
  utc_offset: number;
}

/** An event as it goes up to the account, and as the progress file holds it (PROG-4). */
export type Upload = Omit<AccountEvent, "number">;

/** The backend refused an upload because it can't read an event in it (SYNC-2, SYNC-13). */
export class UnreadableEvents extends Error {}

/** What syncing events needs from the backend, as the signed-in user. */
export interface EventsApi {
  /**
   * Stores events; resolves once the backend has them (SYNC-1, SYNC-2).
   * Rejects with `UnreadableEvents`, having stored none, when it can't read one.
   */
  save(events: readonly Upload[]): Promise<void>;
  /** The user's events numbered above `after`, in order, at most `limit` (SYNC-5). */
  fetch(after: number, limit: number): Promise<AccountEvent[]>;
}

/** The Data API, as the signed-in user (DATA-9). */
export const eventsApi: EventsApi = {
  async save(events) {
    const { error } = await backend().rpc("save_learning_events", { p_events: events });
    // PostgreSQL's class 22: data it can't read (SYNC-13).
    if (error?.code?.startsWith("22")) throw new UnreadableEvents(error.message);
    if (error) throw new Error(error.message);
  },
  async fetch(after, limit) {
    const { data, error } = await backend()
      .from("learning_events")
      .select(
        "number, id, kind, skill_id, revision, rating, feedback, shown_at, answered_at, utc_offset",
      )
      .gt("number", after)
      .order("number")
      .limit(limit);
    if (error) throw new Error(error.message);
    return (data ?? []) as AccountEvent[];
  },
};

const STATE_KEY = "events";

async function readState(db: DeviceDb): Promise<SyncRow> {
  return (await db.sync.get(STATE_KEY)) ?? { key: STATE_KEY, fetched: 0, loaded: false };
}

function reviewUpload(event: ReviewEvent): Upload {
  return {
    id: event.id,
    kind: "review",
    skill_id: event.skillId,
    revision: event.revision,
    rating: event.rating,
    feedback: null,
    shown_at: event.shownAt.toISOString(),
    answered_at: event.ratedAt.toISOString(),
    utc_offset: event.utcOffset,
  };
}

function resetUpload(event: ResetEvent): Upload {
  const at = event.resetAt.toISOString();
  return {
    id: event.id,
    kind: "reset",
    skill_id: event.skillId,
    revision: event.revision,
    rating: null,
    feedback: null,
    shown_at: at,
    answered_at: at,
    utc_offset: event.utcOffset,
  };
}

function studyUpload(event: StudyEvent): Upload {
  const at = event.studiedAt.toISOString();
  return {
    id: event.id,
    kind: "study",
    skill_id: event.skillId,
    revision: event.revision,
    rating: null,
    feedback: null,
    shown_at: at,
    answered_at: at,
    utc_offset: event.utcOffset,
  };
}

function markUpload(event: MarkEvent): Upload {
  const at = event.markedAt.toISOString();
  return {
    id: event.id,
    kind: event.kind,
    skill_id: event.skillId,
    revision: event.revision,
    rating: null,
    feedback: null,
    shown_at: at,
    answered_at: at,
    utc_offset: event.utcOffset,
  };
}

function feedbackUpload(event: ResurfaceEvent): Upload {
  return {
    id: event.id,
    kind: "resurface",
    skill_id: event.skillId,
    revision: event.revision,
    rating: null,
    feedback: event.feedback,
    shown_at: event.shownAt.toISOString(),
    answered_at: event.givenAt.toISOString(),
    utc_offset: event.utcOffset,
  };
}

/** The device's events with this mark, or all of them without one, oldest first, as they go up. */
export async function uploads(mark: Unsaved | null, db: DeviceDb): Promise<Upload[]> {
  const read = <T extends { id: string; unsaved?: Unsaved }>(table: EntityTable<T, "id">) =>
    mark === null ? table.toArray() : table.where("unsaved").equals(mark).toArray();
  const [reviews, feedback, resets, studies, marks] = await Promise.all([
    read(db.reviews),
    read(db.resurfaceEvents),
    read(db.resetEvents),
    read(db.studyEvents),
    read(db.markEvents),
  ]);
  // UUIDv7 IDs sort by when the events were made.
  return [
    ...reviews.map(reviewUpload),
    ...feedback.map(feedbackUpload),
    ...resets.map(resetUpload),
    ...studies.map(studyUpload),
    ...marks.map(markUpload),
  ].sort((a, b) => (a.id < b.id ? -1 : 1));
}

/**
 * Dexie takes a write of 50 rows or more for a change of the whole table. Every
 * open page would then read its data again for each part of an upload, and show
 * nothing new until the last one (SYNC-17).
 */
const NOTED_AT_ONCE = 49;

/** Notes events as set aside, or as saved without a note. */
async function note(events: readonly Upload[], unsaved: Unsaved | undefined, db: DeviceDb) {
  const tables = {
    review: db.reviews,
    resurface: db.resurfaceEvents,
    reset: db.resetEvents,
    study: db.studyEvents,
    mark: db.markEvents,
    unmark: db.markEvents,
  };
  await db.transaction("rw", [...new Set(Object.values(tables))], async () => {
    for (const [kind, table] of Object.entries(tables)) {
      const changed = events.flatMap(({ id, kind: own }) =>
        // Undefined takes the note away; an event deleted meanwhile stays deleted.
        own === kind ? [{ key: id, changes: { unsaved } }] : [],
      );
      for (let i = 0; i < changed.length; i += NOTED_AT_ONCE) {
        const some = changed.slice(i, i + NOTED_AT_ONCE);
        await (table as typeof db.reviews).bulkUpdate(some);
      }
    }
  });
}

/**
 * Saves events to the account and notes them as saved. When the backend can't
 * read one of them, it stores none, so they go up again in halves until each
 * unreadable one is alone, and that one is set aside (SYNC-13). Any other
 * failure rejects, and what isn't saved yet keeps its note.
 */
async function saveEvents(events: readonly Upload[], api: EventsApi, db: DeviceDb): Promise<void> {
  try {
    await api.save(events);
  } catch (error) {
    if (!(error instanceof UnreadableEvents)) throw error;
    if (events.length === 1) return note(events, SET_ASIDE, db);
    const half = Math.ceil(events.length / 2);
    await saveEvents(events.slice(0, half), api, db);
    return saveEvents(events.slice(half), api, db);
  }
  await note(events, undefined, db);
}

/** Saves events in parts of `UPLOAD_BATCH` (SYNC-1). */
async function saveInParts(events: readonly Upload[], api: EventsApi, db: DeviceDb) {
  for (let i = 0; i < events.length; i += UPLOAD_BATCH) {
    await saveEvents(events.slice(i, i + UPLOAD_BATCH), api, db);
  }
}

/** The start whose events set aside went up again (SYNC-13). */
let triedAgain: object | null = null;

/**
 * Uploads the events the backend hasn't confirmed, oldest first, at most
 * `UPLOAD_BATCH` at a time, and notes each batch as saved once the backend
 * has it (SYNC-1). The waiting events are read once for all batches; those
 * made meanwhile go up after them (SYNC-17). The first upload after a start
 * then tries the events set aside (SYNC-13).
 */
export async function uploadEvents(
  api: EventsApi = eventsApi,
  db: DeviceDb = deviceDb(),
): Promise<void> {
  // Read before the upload, so an event set aside by it waits for the next start.
  const start = currentStart();
  const again = triedAgain === start ? [] : await uploads(SET_ASIDE, db);
  for (;;) {
    const waiting = await uploads(WAITING, db);
    if (waiting.length === 0) break;
    await saveInParts(waiting, api, db);
  }
  await saveInParts(again, api, db);
  triedAgain = start;
}

const RATINGS = new Set<number>([1, 2, 3, 4]);
const FEEDBACK = new Set<string>(["less", "fine", "more"]);

/** An account event as stored locally: undefined for an unknown kind, null for an unusable value. */
function toDevice(
  event: AccountEvent,
):
  | { review: ReviewEvent }
  | { feedback: ResurfaceEvent }
  | { reset: ResetEvent }
  | { study: StudyEvent }
  | { mark: MarkEvent }
  | null
  | undefined {
  const common = {
    id: event.id,
    skillId: event.skill_id,
    revision: event.revision,
    utcOffset: event.utc_offset,
  };
  const at = new Date(event.answered_at);
  switch (event.kind) {
    case "review":
      return event.rating !== null && RATINGS.has(event.rating)
        ? {
            review: {
              ...common,
              rating: event.rating as Rating,
              shownAt: new Date(event.shown_at),
              ratedAt: at,
            },
          }
        : null;
    case "resurface":
      return event.feedback !== null && FEEDBACK.has(event.feedback)
        ? {
            feedback: {
              ...common,
              feedback: event.feedback as Feedback,
              shownAt: new Date(event.shown_at),
              givenAt: at,
            },
          }
        : null;
    case "reset":
      return { reset: { ...common, resetAt: at } };
    case "study":
      return { study: { ...common, studiedAt: at } };
    case "mark":
    case "unmark":
      return event.rating === null && event.feedback === null
        ? { mark: { ...common, kind: event.kind, markedAt: at } }
        : null;
    default:
      return undefined;
  }
}

/**
 * Brings the cards in line with events that were just added (SCH-16, UPD-11).
 * A reset after the card's last rating leaves nothing to replay, so its card
 * goes without reading the skill's history.
 */
async function followEvents(
  reviews: readonly ReviewEvent[],
  resets: readonly ResetEvent[],
  scheduler: Scheduler,
  db: DeviceDb,
) {
  const replayed = new Set(reviews.map((event) => event.skillId));
  const newest = new Map<string, number>();
  for (const { skillId, resetAt } of resets) {
    if (replayed.has(skillId)) continue;
    newest.set(skillId, Math.max(newest.get(skillId) ?? 0, resetAt.getTime()));
  }
  const gone: string[] = [];
  for (const card of await db.cards.bulkGet([...newest.keys()])) {
    // Without a card, there is no rating after the last reset, and one more changes nothing.
    if (!card) continue;
    const { cardId, lastReviewAt } = card;
    if (lastReviewAt && lastReviewAt.getTime() < (newest.get(cardId) ?? 0)) gone.push(cardId);
    else replayed.add(cardId);
  }
  await db.cards.bulkDelete(gone);
  await rebuildCards(scheduler, [...replayed], db);
}

/** Computes every card from the whole log at once, after the first load's last page (DEV-19). */
async function rebuildAllCards(scheduler: Scheduler, db: DeviceDb) {
  await db.transaction("rw", [db.reviews, db.resetEvents, db.cards, db.sync], async () => {
    const [reviews, resets] = await Promise.all([db.reviews.toArray(), db.resetEvents.toArray()]);
    const resetsOf = bySkill(resets);
    const cards = [...bySkill(reviews)].flatMap(
      ([skillId, own]) => replay(scheduler, skillId, own, resetsOf.get(skillId)) ?? [],
    );
    await db.cards.clear();
    await db.cards.bulkPut(cards);
    const { cardsOutdated: _, ...state } = await readState(db);
    await db.sync.put(state);
  });
}

/**
 * Adds one page of the account's events to the device's logs, rebuilds the
 * cards of the skills they rated or started over from the merged log (SCH-16,
 * UPD-11; a finished lesson has no card, CRS-9), and remembers the highest number, in one transaction (SYNC-5,
 * SYNC-6). Events the device already has, such as its own, change nothing. On
 * the first load, the cards wait for the last page (DEV-19).
 */
async function mergePage(
  page: readonly AccountEvent[],
  held: boolean,
  scheduler: Scheduler,
  db: DeviceDb,
) {
  const tables = [
    db.reviews,
    db.resurfaceEvents,
    db.resetEvents,
    db.studyEvents,
    db.markEvents,
    db.marked,
    db.takenBack,
    db.cards,
    db.sync,
  ];
  return db.transaction("rw", tables, async () => {
    const state = await readState(db);
    let fetched = state.fetched;
    const reviews: ReviewEvent[] = [];
    const feedback: ResurfaceEvent[] = [];
    const resets: ResetEvent[] = [];
    const studies: StudyEvent[] = [];
    const marks: MarkEvent[] = [];
    for (const event of page) {
      const device = toDevice(event);
      if (device === undefined) held = true;
      if (!held) fetched = Math.max(fetched, event.number);
      if (!device) continue;
      if ("review" in device) reviews.push(device.review);
      else if ("feedback" in device) feedback.push(device.feedback);
      else if ("reset" in device) resets.push(device.reset);
      else if ("study" in device) studies.push(device.study);
      else marks.push(device.mark);
    }
    const knownReviews = await db.reviews.bulkGet(reviews.map((event) => event.id));
    const newReviews = reviews.filter((_, i) => knownReviews[i] === undefined);
    const knownFeedback = await db.resurfaceEvents.bulkGet(feedback.map((event) => event.id));
    const knownResets = await db.resetEvents.bulkGet(resets.map((event) => event.id));
    const newResets = resets.filter((_, i) => knownResets[i] === undefined);
    await db.reviews.bulkAdd(newReviews);
    await db.resurfaceEvents.bulkAdd(feedback.filter((_, i) => knownFeedback[i] === undefined));
    await db.resetEvents.bulkAdd(newResets);
    const knownStudies = await db.studyEvents.bulkGet(studies.map((event) => event.id));
    await db.studyEvents.bulkAdd(studies.filter((_, i) => knownStudies[i] === undefined));
    const knownMarks = await db.markEvents.bulkGet(marks.map((event) => event.id));
    await addMarks(
      marks.filter((_, i) => knownMarks[i] === undefined),
      db,
    );
    if (!state.loaded) {
      await db.sync.put({ ...state, fetched, cardsOutdated: true });
      return held;
    }
    await followEvents(newReviews, newResets, scheduler, db);
    if (fetched !== state.fetched) await db.sync.put({ ...state, fetched });
    return held;
  });
}

/**
 * Fetches the account's events after the highest number seen, page by page,
 * and merges them (SYNC-5, SYNC-6). An interrupted first load goes on where
 * it stopped, and computes the cards at its end (DEV-19).
 */
export async function fetchEvents(
  api: EventsApi = eventsApi,
  db: DeviceDb = deviceDb(),
): Promise<void> {
  let scheduler: Scheduler | undefined;
  let cursor = (await readState(db)).fetched;
  let held = false;
  for (;;) {
    const page = await api.fetch(cursor, FETCH_PAGE);
    const last = page.at(-1);
    if (!last) break;
    scheduler ??= await createScheduler();
    held = await mergePage(page, held, scheduler, db);
    if (page.length < FETCH_PAGE) break;
    cursor = last.number;
  }
  if ((await readState(db)).cardsOutdated) {
    await rebuildAllCards(scheduler ?? (await createScheduler()), db);
  }
}

/** Whether the device has loaded the account's data (SYNC-9). */
export async function isLoaded(db: DeviceDb = deviceDb()): Promise<boolean> {
  return (await readState(db)).loaded;
}

/** Marks the device as loaded: it starts from its own data from now on (SYNC-9, DEV-9). */
export async function markLoaded(db: DeviceDb = deviceDb()): Promise<void> {
  await db.transaction("rw", db.sync, async () => {
    await db.sync.put({ ...(await readState(db)), loaded: true });
  });
}

// Sessions hold fetches back (SYNC-7): a counter, since Keep going starts
// the next session before the last one's screen is gone.
let sessions = 0;

/** What the account menu shows of sync (SYNC-11). */
export interface SyncActivity {
  /** A sync is uploading or fetching. */
  running: boolean;
  /** The last sync failed, and none has succeeded since. */
  failed: boolean;
}

let activity: SyncActivity = { running: false, failed: false };
const listeners = new Set<() => void>();

function setActivity(next: SyncActivity) {
  activity = next;
  for (const listener of listeners) listener();
}

/** For `useSyncExternalStore`: the current activity. */
export function syncActivity(): SyncActivity {
  return activity;
}

/** For `useSyncExternalStore`: calls `listener` whenever the activity changes. */
export function onSyncActivity(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/**
 * Uploads, then fetches unless a session runs (SYNC-1, SYNC-5, SYNC-7).
 * Rejects when the backend can't be reached or refuses.
 */
export async function syncEvents(
  api: EventsApi = eventsApi,
  db: DeviceDb = deviceDb(),
): Promise<void> {
  setActivity({ ...activity, running: true });
  try {
    await noting("saving", db, () => uploadEvents(api, db));
    if (sessions === 0) await fetchEvents(api, db);
    setActivity({ running: false, failed: false });
  } catch (error) {
    setActivity({ running: false, failed: true });
    throw error;
  }
}

const runOnce = oneAtATime(() => syncEvents());

/**
 * Syncs, one sync at a time; a sync asked for while one runs follows it
 * (SYNC-8). Offline, nothing is tried: the "online" event asks again.
 */
export function syncEventsNow(): Promise<void> {
  if (typeof navigator !== "undefined" && !navigator.onLine) return Promise.resolve();
  return runOnce().catch(() => {
    // The next trigger tries again; the account menu shows the failure (SYNC-11).
  });
}

let afterAnswer: ReturnType<typeof setTimeout> | undefined;

/** Syncs a few seconds after a rating or a feedback; more answers meanwhile wait for the same sync (SYNC-8). */
export function syncAfterAnswer(): void {
  clearTimeout(afterAnswer);
  afterAnswer = setTimeout(() => void syncEventsNow(), AFTER_ANSWER_MS);
}

/**
 * Holds fetches back while a session runs (SYNC-7). The returned function
 * ends the hold; when the last session ends, the app syncs (SYNC-8).
 */
export function holdFetches(): () => void {
  sessions++;
  let held = true;
  return () => {
    if (!held) return;
    held = false;
    sessions--;
    if (sessions === 0) void syncEventsNow();
  };
}

/**
 * Loads the account's data onto a device that hasn't loaded it (SYNC-9): the
 * sources (DEV-5), then all events, then marks the device as loaded. Rejects
 * when either fails (SYNC-10); what arrived stays, and **Try again** goes on.
 * Once loaded, the device checks its sources for updates (UPD-1).
 */
export async function loadAccount(db: DeviceDb = deviceDb()): Promise<void> {
  await syncSources();
  await runOnce();
  await markLoaded(db);
  void refreshSources(db);
}

/**
 * Brings the sources up to date: once the device has loaded the account's
 * data, it asks the source function to check them (UPD-1, at most every 10
 * minutes), then reads the subscriptions (DEV-5). Never rejects: the next
 * start, visit or "online" event tries again.
 */
export async function refreshSources(
  db: DeviceDb = deviceDb(),
  check: () => Promise<boolean> = () => checkForUpdates(),
  download: () => Promise<unknown> = syncSources,
): Promise<void> {
  try {
    if (await isLoaded(db)) await check();
    await download();
  } catch {
    // Tried again on the next occasion.
  }
}

/** Reads the sources again while that keeps failing, so Today's line goes away by itself (SYNC-14). */
export async function retrySources(db: DeviceDb = deviceDb()): Promise<void> {
  const failing = await db.failures.get("sources").catch(() => undefined);
  if (failing) await refreshSources(db);
}

/**
 * Uploads what the backend hasn't confirmed before signing out (ACC-11).
 * Resolves to whether nothing is left unsaved; offline it tries nothing.
 */
export async function saveBeforeSignOut(
  api: EventsApi = eventsApi,
  db: DeviceDb = deviceDb(),
): Promise<boolean> {
  if (typeof navigator !== "undefined" && !navigator.onLine) return false;
  try {
    await noting("saving", db, () => uploadEvents(api, db));
  } catch {
    return false;
  }
  return (await unsavedReviewCount(db)) === 0;
}

/** The account menu's line on where this device's progress stands (SYNC-11). */
export type SyncLine =
  { kind: "saved" } | { kind: "saving" | "offline" | "failed" | "setAside"; count: number };

/**
 * Which line fits: while reviews wait, offline, failed after a failed sync,
 * or saving, also while a sync is about to start. When none waits, those set
 * aside (SYNC-13), or saved.
 */
export function syncLine(
  { waiting, setAside }: UnsavedReviews,
  online: boolean,
  activity: SyncActivity,
): SyncLine {
  if (waiting === 0)
    return setAside > 0 ? { kind: "setAside", count: setAside } : { kind: "saved" };
  if (!online) return { kind: "offline", count: waiting };
  if (activity.failed && !activity.running) return { kind: "failed", count: waiting };
  return { kind: "saving", count: waiting };
}
