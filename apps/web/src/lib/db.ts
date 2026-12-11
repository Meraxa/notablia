import type { Card, ResurfaceEvent, ReviewEvent } from "@notablia/scheduler";
import { Dexie, type EntityTable, type Table } from "dexie";

// The local database (docs/architecture/device-data.md, "The local database").

export const DATABASE_NAME = "notablia";

/** A subscription and its accepted version. */
export interface SourceRow {
  feedId: string;
  url: string;
  versionId: string;
  title: string;
  author: string | null;
  homepage: string | null;
  itemCount: number;
  /** When it was subscribed: sources are learned in this order (SCH-6). */
  addedAt: Date;
}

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
  reviews: EntityTable<ReviewEvent, "id">;
  resurfaceEvents: EntityTable<ResurfaceEvent, "id">;
  cards: EntityTable<Card, "cardId">;
  settings: EntityTable<SettingRow, "name">;
  // The items last opened in Search (SEARCH-12), keyed by [feedId, itemId].
  searchHistory: Table<HistoryRow, [string, string]>;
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
  return db;
}

let current: DeviceDb | undefined;

/** The page's one connection to the local database, opened on first use. */
export function deviceDb(): DeviceDb {
  current ??= open();
  return current;
}

/** Closes the connection, so the database can be deleted (ACC-10); the next use opens it again. */
export function closeDeviceDb(): void {
  current?.close();
  current = undefined;
}

/**
 * The device's offset from UTC at `at`, in minutes east of UTC (DEV-13): 60
 * in Berlin in winter, -300 in New York.
 */
export function utcOffset(at: Date): number {
  // 0 - x, so UTC is 0 and not -0.
  return 0 - at.getTimezoneOffset();
}

/** A skill's ID: one `recall` skill per concept (docs/architecture/scheduling.md). */
export function recallSkill(feedId: string, itemId: string): string {
  return `${feedId}/${itemId}/recall`;
}

/** A quote's one skill, `resurface` (docs/architecture/scheduling.md). */
export function resurfaceSkill(feedId: string, itemId: string): string {
  return `${feedId}/${itemId}/resurface`;
}
