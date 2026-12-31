import type { FeedCredit } from "@notablia/feed";
import type {
  Card,
  MarkEvent,
  ResetEvent,
  ResurfaceEvent,
  ReviewEvent,
  StudyEvent,
} from "@notablia/scheduler";
import { Dexie, type EntityTable, type Table } from "dexie";
import { lastDecisions } from "./marks";

// The local database (docs/architecture/device-data.md, "The local database").

export const DATABASE_NAME = "notablia";

/** The moment a pause "until you resume" ends: never (SRC-20). */
export const PAUSED_INDEFINITELY = new Date(8.64e15);

/** The last update a subscription accepted (UPD-13). */
export interface LastUpdate {
  at: Date;
  added: number;
  changed: number;
  removed: number;
}

/**
 * Why the update checks of a source's feed fail, and since when (UPD-4,
 * UPD-23): the source function's error code, with its detail if it has one.
 */
export interface FetchFailure {
  error: string;
  detail: string | null;
  since: Date;
}

/** A newer version of a source than the accepted copy, as the device compared it (UPD-7). */
export interface PendingUpdate {
  versionId: string;
  added: number;
  changed: number;
  removed: number;
  /** Changed items that are big changes (UPD-9), by the cards when it was compared. */
  big: number;
}

/** A subscription as the account keeps it, with its accepted version. */
export interface Subscription {
  feedId: string;
  /** The feed's address, or null for a hosted source (HOST-15). */
  url: string | null;
  /**
   * Whether a file or an agent created a hosted source (HOST-6), or a
   * repository uploads it (UP-9); null for a feed with an address.
   */
  origin: "file" | "agent" | "repository" | null;
  versionId: string;
  title: string;
  author: string | null;
  homepage: string | null;
  description: string | null;
  /** An SPDX license identifier (FEED-14). */
  license: string | null;
  /** The works the source is based on (FEED-15). */
  credits: readonly FeedCredit[] | null;
  itemCount: number;
  /** When it was subscribed: sources are learned in this order (SCH-6). */
  addedAt: Date;
  /** Update automatically (UPD-17). */
  autoUpdate: boolean;
  /** When the pause ends, `PAUSED_INDEFINITELY` until the user resumes, or null (SRC-20). */
  pausedUntil: Date | null;
  lastUpdate: LastUpdate | null;
  /** The feed's newest version (UPD-3), or null when there is none. */
  newestVersionId: string | null;
  failure: FetchFailure | null;
  /** When its repository last uploaded it (UP-9); null for every other source. */
  uploadedAt: Date | null;
}

/** A subscription on the device, with what only the device knows of it. */
export interface SourceRow extends Subscription {
  /** The update waiting for the user, or null (UPD-7). */
  update: PendingUpdate | null;
  /** The version put off with Later, on this device only (UPD-20). */
  laterVersionId: string | null;
}

/**
 * A new source from an agent that waits for the user to add it (HOST-17),
 * kept apart from the user's sources and without its items (DEV-5).
 */
export interface WaitingSourceRow {
  feedId: string;
  /** The feed's newest version, which the preview shows and **Add** accepts (HOST-20). */
  versionId: string;
  title: string;
  author: string | null;
  homepage: string | null;
  description: string | null;
  /** An SPDX license identifier (FEED-14). */
  license: string | null;
  /** The works the source is based on (FEED-15). */
  credits: readonly FeedCredit[] | null;
  /** Items that can be learned. */
  itemCount: number;
  /** Items left out of learning (FEED-5). */
  skippedCount: number;
  /** The items that can be learned, by policy (SRC-6). */
  policyCounts: Readonly<Record<string, number>>;
  /** When the agent created it (HOST-18, HOST-20). */
  createdAt: Date;
  /** Put off with Later, on this device only (HOST-19). */
  putOff: boolean;
}

/** A source's state before anything happened to it: no switch, pause, update, failure or upload. */
export const SOURCE_DEFAULTS = {
  autoUpdate: false,
  pausedUntil: null,
  lastUpdate: null,
  newestVersionId: null,
  failure: null,
  uploadedAt: null,
  update: null,
  laterVersionId: null,
} as const satisfies Omit<
  SourceRow,
  keyof Omit<
    Subscription,
    "autoUpdate" | "pausedUntil" | "lastUpdate" | "newestVersionId" | "failure" | "uploadedAt"
  >
>;

/**
 * An item of an accepted version, of any kind the backend stores (KIND-4).
 * Which of them this app learns is up to `learns` (KIND-5).
 */
export interface ItemRow {
  feedId: string;
  itemId: string;
  position: number;
  revision: string;
  kind: string;
  policy: string;
  /** The kind's content, exactly as the backend stores it (KIND-3). */
  content: Record<string, unknown>;
  url: string | null;
}

/** An item as version 1 stored it: concepts only, their term and body as columns. */
interface ItemRowV1 {
  feedId: string;
  itemId: string;
  position: number;
  revision: string;
  kind: "concept";
  term: string;
  body: string;
  url: string | null;
}

/** A setting the user changed (SET-2, SET-4). */
export interface SettingRow {
  name: string;
  value: number;
  /** When the user changed it, by this device's clock or the account's. */
  changedAt: Date;
  /** Whether the change still has to be sent to the account (SET-4). */
  unsent: boolean;
}

/** The mark of an event that waits for its upload (SYNC-1). */
export const WAITING = 1;
/** The mark of an event the backend can't read, set aside so it doesn't hold back the others (SYNC-13). */
export const SET_ASIDE = 2;
/** Why an event isn't saved to the account; a saved one has no mark. */
export type Unsaved = typeof WAITING | typeof SET_ASIDE;

/** A rating as the device keeps it: `unsaved` while the backend hasn't confirmed it (SYNC-1). */
export type ReviewRow = ReviewEvent & { unsaved?: Unsaved };

/** A feedback on a quote as the device keeps it, marked like a rating (SYNC-1). */
export type FeedbackRow = ResurfaceEvent & { unsaved?: Unsaved };

/** A skill started over as the device keeps it, marked like a rating (UPD-11, SYNC-1). */
export type ResetRow = ResetEvent & { unsaved?: Unsaved };

/** A finished lesson as the device keeps it, marked like a rating (CRS-9, SYNC-1). */
export type StudyRow = StudyEvent & { unsaved?: Unsaved };

/** A mark or its taking back, with its upload state (DEV-20, SYNC-1). */
export type MarkRow = MarkEvent & { unsaved?: Unsaved };

/** Where sync stands on this device (SYNC-5, SYNC-9). */
export interface SyncRow {
  key: "events";
  /** The highest event number read without passing an unknown kind (SYNC-15). */
  fetched: number;
  /** Whether the device has loaded the account's data. */
  loaded: boolean;
  /** The first load stored events whose cards aren't computed yet (DEV-19). */
  cardsOutdated?: true;
}

/** A source from a file this device saw removed, whose progress it deletes (HOST-14). */
export interface RemovedSourceRow {
  feedId: string;
}

/** A sound or a picture that is on the device; its file is in Cache Storage (MEDIA-10, `media-files.ts`). */
export interface MediaRow {
  sha256: string;
}

/** What keeps failing, saving to the account or reading the sources from it (SYNC-14). */
export interface FailureRow {
  what: "saving" | "sources";
  /** The first failure after the last success. */
  since: Date;
}

/** A way to practise words the user can't use right now, on this device only (VOC-19, VOC-22). */
export interface PausedWayRow {
  way: "listen" | "speak";
  /** When that was noticed; the pause lasts an hour. */
  since: Date;
}

/** A hint the user no longer needs on this device, such as who turns speech into text (VOC-21). */
export interface SeenHintRow {
  hint: "speech";
}

/** The last decision on a skill, computed from `markEvents` (DEV-20); only `marks.ts` writes either. */
export type MarkedRow = Pick<MarkEvent, "skillId" | "kind" | "markedAt" | "id">;

/** An item opened in Search (SEARCH-12). */
export interface HistoryRow {
  feedId: string;
  itemId: string;
  openedAt: Date;
}

export type DeviceDb = Dexie & {
  sources: EntityTable<SourceRow, "feedId">;
  // Keyed by [feedId, itemId].
  items: Table<ItemRow, [string, string]>;
  reviews: EntityTable<ReviewRow, "id">;
  resurfaceEvents: EntityTable<FeedbackRow, "id">;
  resetEvents: EntityTable<ResetRow, "id">;
  studyEvents: EntityTable<StudyRow, "id">;
  markEvents: EntityTable<MarkRow, "id">;
  marked: EntityTable<MarkedRow, "skillId">;
  takenBack: EntityTable<MarkedRow, "skillId">;
  cards: EntityTable<Card, "cardId">;
  settings: EntityTable<SettingRow, "name">;
  // The items last opened in Search (SEARCH-12), keyed by [feedId, itemId].
  searchHistory: Table<HistoryRow, [string, string]>;
  removedSources: EntityTable<RemovedSourceRow, "feedId">;
  waitingSources: EntityTable<WaitingSourceRow, "feedId">;
  sync: EntityTable<SyncRow, "key">;
  media: EntityTable<MediaRow, "sha256">;
  failures: EntityTable<FailureRow, "what">;
  pausedWays: EntityTable<PausedWayRow, "way">;
  seenHints: EntityTable<SeenHintRow, "hint">;
};

function open(): DeviceDb {
  const db = new Dexie(DATABASE_NAME) as DeviceDb;
  db.version(1).stores({
    sources: "feedId, addedAt",
    items: "[feedId+itemId], feedId",
    reviews: "id, skillId, ratedAt",
    cards: "cardId",
  });
  // Version 2: an item's content is one object (KIND-4), and a review records
  // the device's offset from UTC (DEV-13). The tables and keys stay.
  db.version(2)
    .stores({})
    .upgrade(async (tx) => {
      await tx
        .table("items")
        .toCollection()
        .modify((row: ItemRowV1 & Partial<ItemRow>) => {
          const { term, body } = row;
          row.policy = "memorize";
          row.content = { term, body };
          delete (row as Partial<ItemRowV1>).term;
          delete (row as Partial<ItemRowV1>).body;
        });
      // Version 1 didn't record the offset; the device's offset at the time
      // of the rating is what it was, unless the device changed time zone.
      await tx
        .table("reviews")
        .toCollection()
        .modify((event: Partial<ReviewEvent> & { ratedAt: Date }) => {
          event.utcOffset ??= utcOffset(event.ratedAt);
        });
    });
  // Version 3: the settings the user changed (SET-2).
  db.version(3).stores({ settings: "name" });
  // Version 4: the feedback on quotes (RES-6).
  db.version(4).stores({ resurfaceEvents: "id, skillId, givenAt" });
  // Version 5: the items last opened in Search (SEARCH-12).
  db.version(5).stores({ searchHistory: "[feedId+itemId], openedAt" });
  // Version 6: events the backend hasn't confirmed are marked `unsaved`
  // (SYNC-1); the events from before had never reached it. The `sync` table
  // keeps where fetching stands (SYNC-5, SYNC-9).
  db.version(6)
    .stores({
      reviews: "id, skillId, ratedAt, unsaved",
      resurfaceEvents: "id, skillId, givenAt, unsaved",
      sync: "key",
    })
    .upgrade(async (tx) => {
      for (const table of ["reviews", "resurfaceEvents"]) {
        await tx
          .table(table)
          .toCollection()
          .modify((event: { unsaved?: 1 }) => {
            event.unsaved = 1;
          });
      }
    });
  // Version 7: what a source knows of its updates, pause and switch
  // (UPD-7, UPD-13, UPD-17, UPD-20, UPD-23, SRC-20), and the resets of skills
  // (UPD-11). The next read of the subscriptions fills in the account's part.
  db.version(7)
    .stores({ resetEvents: "id, skillId, resetAt, unsaved" })
    .upgrade(async (tx) => {
      await tx
        .table("sources")
        .toCollection()
        .modify((row: Partial<SourceRow>) => {
          row.autoUpdate ??= false;
          row.pausedUntil ??= null;
          row.lastUpdate ??= null;
          row.newestVersionId ??= null;
          row.failure ??= null;
          row.update ??= null;
          row.laterVersionId ??= null;
        });
    });
  // Version 8: a source's description, license and credits (FEED-14, FEED-15).
  // The next read of the subscriptions fills them in.
  db.version(8)
    .stores({})
    .upgrade(async (tx) => {
      await tx
        .table("sources")
        .toCollection()
        .modify((row: Partial<SourceRow>) => {
          row.description ??= null;
          row.license ??= null;
          row.credits ??= null;
        });
    });
  // Version 9: finished lessons (CRS-9, DEV-3).
  db.version(9).stores({ studyEvents: "id, skillId, studiedAt, unsaved" });
  // Version 10: the sources from files removed on the account, whose cards
  // and events the device deletes at every read of the subscriptions (HOST-14).
  db.version(10).stores({ removedSources: "feedId" });
  // Version 11: the new sources from agents that wait (HOST-17, DEV-5), and
  // where each hosted source came from (HOST-6). Every hosted source so far
  // came from a file; the next read of the subscriptions fills in the rest.
  db.version(11)
    .stores({ waitingSources: "feedId" })
    .upgrade(async (tx) => {
      await tx
        .table("sources")
        .toCollection()
        .modify((row: Partial<SourceRow>) => {
          row.origin ??= row.url === null ? "file" : null;
        });
    });
  // Version 12: the account gave the numbers of a removed source's events
  // again (SYNC-3), so a device may have passed over events it never saw. It
  // fetches the whole log once more; events it has already are skipped (SYNC-6).
  db.version(12)
    .stores({})
    .upgrade(async (tx) => {
      await tx
        .table("sync")
        .toCollection()
        .modify((row: SyncRow) => {
          row.fetched = 0;
        });
    });
  // Version 13: when a repository last uploaded a source (UP-9). The next read
  // of the subscriptions fills it in, with where the source comes from.
  db.version(13)
    .stores({})
    .upgrade(async (tx) => {
      await tx
        .table("sources")
        .toCollection()
        .modify((row: Partial<SourceRow>) => {
          row.uploadedAt ??= null;
        });
    });
  // Version 14: the sounds of the accepted versions (MEDIA-10).
  db.version(14).stores({ media: "sha256" });
  // Version 15: the ways to practise the user can't use right now (VOC-19).
  db.version(15).stores({ pausedWays: "way" });
  // Version 16: the hints the user no longer needs (VOC-21).
  db.version(16).stores({ seenHints: "hint" });
  // Version 17: what keeps failing (SYNC-14). The sounds' files moved to Cache
  // Storage (MEDIA-10); those from before are downloaded once more.
  db.version(17)
    .stores({ failures: "what" })
    .upgrade(async (tx) => {
      await tx.table("media").clear();
    });
  // Version 18: marks and their takings back (DEV-20). Reread events older
  // apps passed over, without changing the existing logs or pending uploads (SYNC-16).
  db.version(18)
    .stores({ markEvents: "id, skillId, markedAt, unsaved" })
    .upgrade(async (tx) => {
      await tx.table("sync").update("events", { fetched: 0 });
    });
  // Version 19: the last decision on each skill, so nothing reads all mark events (DEV-17, DEV-20).
  db.version(19)
    .stores({ marked: "skillId", takenBack: "skillId" })
    .upgrade(async (tx) => {
      const last = lastDecisions(await tx.table("markEvents").toArray());
      await tx.table("marked").bulkAdd(last.filter(({ kind }) => kind === "mark"));
      await tx.table("takenBack").bulkAdd(last.filter(({ kind }) => kind === "unmark"));
    });
  return db;
}

let current: DeviceDb | undefined;
let start: object = {};

/**
 * Stands for this start of the app with this account's data, for what counts
 * until the next one (SYNC-13, MEDIA-15), also when the browser closed the
 * database in between.
 */
export function currentStart(): object {
  return start;
}

/**
 * The page's one connection to the local database, opened on first use, and
 * again after the browser closed it, as it does when the disk is full (DEV-15).
 */
export function deviceDb(): DeviceDb {
  if (!current) {
    const db = open();
    db.on("close", () => {
      if (current === db) current = undefined;
    });
    current = db;
  }
  return current;
}

/** Closes the connection, so the database can be deleted (ACC-10); the next use opens it again. */
export function closeDeviceDb(): void {
  current?.close();
  current = undefined;
  start = {};
}

/**
 * The device's offset from UTC at `at`, in minutes east of UTC (DEV-13): 60
 * in Berlin in winter, -300 in New York.
 */
export function utcOffset(at: Date): number {
  // 0 - x, so UTC is 0 and not -0.
  return 0 - at.getTimezoneOffset();
}

/** Whether a source is paused at `now`, by the device's clock (SRC-21, SRC-22). */
export function isPaused(source: Pick<SourceRow, "pausedUntil">, now: Date): boolean {
  return source.pausedUntil !== null && now < source.pausedUntil;
}

/** A skill's ID (KIND-7): its item and the skill's name from the item's kind. */
export function skillId(feedId: string, itemId: string, name: string): string {
  return `${feedId}/${itemId}/${name}`;
}

/** A concept's one skill, `recall` (docs/architecture/scheduling.md). */
export function recallSkill(feedId: string, itemId: string): string {
  return skillId(feedId, itemId, "recall");
}

/** A lesson's one skill, `study`, which has no card (CRS-9). */
export function studySkill(feedId: string, itemId: string): string {
  return skillId(feedId, itemId, "study");
}

/** A quote's one skill, `resurface` (docs/architecture/scheduling.md). */
export function resurfaceSkill(feedId: string, itemId: string): string {
  return skillId(feedId, itemId, "resurface");
}
