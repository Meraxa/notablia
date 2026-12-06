import type { Card, ReviewEvent } from "@notablia/scheduler";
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

/** An item of an accepted version. */
export interface ItemRow {
  feedId: string;
  itemId: string;
  position: number;
  revision: string;
  kind: "concept";
  term: string;
  body: string;
  url: string | null;
}

export type DeviceDb = Dexie & {
  sources: EntityTable<SourceRow, "feedId">;
  // Keyed by [feedId, itemId].
  items: Table<ItemRow, [string, string]>;
  reviews: EntityTable<ReviewEvent, "id">;
  cards: EntityTable<Card, "cardId">;
};

function open(): DeviceDb {
  const db = new Dexie(DATABASE_NAME) as DeviceDb;
  db.version(1).stores({
    sources: "feedId, addedAt",
    items: "[feedId+itemId], feedId",
    reviews: "id, skillId, ratedAt",
    cards: "cardId",
  });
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

/** A skill's ID: one `recall` skill per concept (docs/architecture/scheduling.md). */
export function recallSkill(feedId: string, itemId: string): string {
  return `${feedId}/${itemId}/recall`;
}
