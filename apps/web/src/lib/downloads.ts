import type { FeedCredit } from "@notablia/feed";
import { backend } from "./backend";
import {
  type DeviceDb,
  deviceDb,
  type FetchFailure,
  type ItemRow,
  PAUSED_INDEFINITELY,
  type PendingUpdate,
  type SourceRow,
  type Subscription,
  type WaitingSourceRow,
} from "./db";
import { noting } from "./failures";
import { forgetMarks, readMarked } from "./marks";
import { syncMedia } from "./media";
import { oneAtATime } from "./one-at-a-time";
import { pendingUpdate } from "./updates";

// Getting items onto the device (DEV-5 to DEV-8), the sources the user no
// longer has off it (SRC-23), and what each source's update brings (UPD-7).
// docs/architecture/device-data.md, "Getting items onto the device".

/** The Data API returns at most this many rows per read. */
export const PAGE_SIZE = 1000;

/** A new source from an agent as the account keeps it, before the device counts its items (HOST-17). */
export type WaitingSubscription = Omit<WaitingSourceRow, "policyCounts" | "putOff">;

/** The user's subscriptions, read at once so a source is never in both or neither. */
export interface Subscriptions {
  /** Those with an accepted version. */
  accepted: Subscription[];
  /** New sources from agents that wait to be added, with their newest version (HOST-17). */
  waiting: WaitingSubscription[];
}

/** What the download reads from the backend, as the signed-in user. */
export interface SourcesApi {
  subscriptions(): Promise<Subscriptions>;
  /** One page of a version's items, in feed order. */
  items(feedId: string, versionId: string, offset: number, limit: number): Promise<ItemRow[]>;
  /** One page of the policies of a version's items (SRC-6). */
  policies(versionId: string, offset: number, limit: number): Promise<string[]>;
}

interface Problem {
  message: string;
}

function rows<T>(result: { data: unknown; error: Problem | null }): T[] {
  if (result.error) throw new Error(result.error.message);
  return (result.data ?? []) as T[];
}

interface VersionRecord {
  title: string;
  author: string | null;
  homepage: string | null;
  description: string | null;
  license: string | null;
  credits: FeedCredit[] | null;
  item_count: number;
  skipped_count: number;
}

interface SubscriptionRecord {
  feed_id: string;
  /** Null while a new source from an agent waits (HOST-17). */
  accepted_version_id: string | null;
  created_at: string;
  auto_update: boolean;
  paused_until: string | null;
  updated_at: string | null;
  updated_new: number | null;
  updated_changed: number | null;
  updated_removed: number | null;
  feeds: {
    url: string | null;
    origin: string | null;
    newest_version_id: string | null;
    /** For a source from a repository, its last upload (UP-9). */
    fetched_at: string | null;
    fetch_error: string | null;
    failing_since: string | null;
    /** The newest version, which a waiting source's preview shows (HOST-20). */
    newest: VersionRecord | null;
  } | null;
  /** The accepted version. */
  feed_versions: VersionRecord | null;
}

interface ItemRecord {
  item_id: string;
  position: number;
  revision: string;
  url: string | null;
  policy: string;
  item_revisions: { kind: string; content: unknown } | null;
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** A pause's end as PostgreSQL sends it: a time, or "infinity" until the user resumes (SRC-20). */
export function pauseEnd(value: string | null): Date | null {
  if (value === null) return null;
  if (value === "infinity") return PAUSED_INDEFINITELY;
  const end = new Date(value);
  return Number.isNaN(end.getTime()) ? null : end;
}

/** The failure `feeds.fetch_error` keeps as JSON, with its start (UPD-4); null if it can't be read. */
export function fetchFailure(error: string | null, since: string | null): FetchFailure | null {
  if (error === null || since === null) return null;
  try {
    const parsed = JSON.parse(error) as { error?: unknown; detail?: unknown };
    if (typeof parsed.error !== "string") return null;
    return {
      error: parsed.error,
      detail: typeof parsed.detail === "string" ? parsed.detail : null,
      since: new Date(since),
    };
  } catch {
    return null;
  }
}

function originOf(value: string | null): Subscription["origin"] {
  return value === "file" || value === "agent" || value === "repository" ? value : null;
}

function subscriptionOf(record: SubscriptionRecord): Subscription[] {
  const { feeds, feed_versions, accepted_version_id } = record;
  if (!feeds || !feed_versions || accepted_version_id === null) return [];
  const { updated_at, updated_new, updated_changed, updated_removed } = record;
  const origin = originOf(feeds.origin);
  return [
    {
      feedId: record.feed_id,
      url: feeds.url,
      origin,
      versionId: accepted_version_id,
      title: feed_versions.title,
      author: feed_versions.author,
      homepage: feed_versions.homepage,
      description: feed_versions.description,
      license: feed_versions.license,
      credits: feed_versions.credits,
      itemCount: feed_versions.item_count,
      addedAt: new Date(record.created_at),
      autoUpdate: record.auto_update,
      pausedUntil: pauseEnd(record.paused_until),
      lastUpdate:
        updated_at !== null &&
        updated_new !== null &&
        updated_changed !== null &&
        updated_removed !== null
          ? {
              at: new Date(updated_at),
              added: updated_new,
              changed: updated_changed,
              removed: updated_removed,
            }
          : null,
      newestVersionId: feeds.newest_version_id,
      failure: fetchFailure(feeds.fetch_error, feeds.failing_since),
      uploadedAt:
        origin === "repository" && feeds.fetched_at !== null ? new Date(feeds.fetched_at) : null,
    },
  ];
}

function waitingOf(record: SubscriptionRecord): WaitingSubscription[] {
  const newest = record.feeds?.newest;
  const versionId = record.feeds?.newest_version_id;
  if (record.accepted_version_id !== null || !newest || !versionId) return [];
  return [
    {
      feedId: record.feed_id,
      versionId,
      title: newest.title,
      author: newest.author,
      homepage: newest.homepage,
      description: newest.description,
      license: newest.license,
      credits: newest.credits,
      itemCount: newest.item_count,
      skippedCount: newest.skipped_count,
      createdAt: new Date(record.created_at),
    },
  ];
}

const VERSION_COLUMNS =
  "title, author, homepage, description, license, credits, item_count, skipped_count";

/** The Data API, read with the user's session (DATA-2, DATA-3). */
export const dataApi: SourcesApi = {
  async subscriptions() {
    const records = rows<SubscriptionRecord>(
      await backend()
        .from("subscriptions")
        .select(
          `feed_id, accepted_version_id, created_at, auto_update, paused_until, updated_at, updated_new, updated_changed, updated_removed, feeds(url, origin, newest_version_id, fetched_at, fetch_error, failing_since, newest:feed_versions!feeds_newest_version_fkey(${VERSION_COLUMNS})), feed_versions(${VERSION_COLUMNS})`,
        )
        .order("created_at"),
    );
    return { accepted: records.flatMap(subscriptionOf), waiting: records.flatMap(waitingOf) };
  },

  async policies(versionId, offset, limit) {
    const records = rows<{ policy: string }>(
      await backend()
        .from("feed_version_items")
        .select("policy")
        .eq("version_id", versionId)
        .order("position")
        .range(offset, offset + limit - 1),
    );
    return records.map((record) => record.policy);
  },

  async items(feedId, versionId, offset, limit) {
    const records = rows<ItemRecord>(
      await backend()
        .from("feed_version_items")
        .select("item_id, position, revision, policy, url, item_revisions(kind, content)")
        .eq("version_id", versionId)
        .order("position")
        .range(offset, offset + limit - 1),
    );
    // Every kind is kept, also those this app doesn't learn yet (KIND-4, KIND-5).
    return records.flatMap(({ item_id, position, revision, policy, url, item_revisions }) =>
      item_revisions && isObject(item_revisions.content)
        ? [
            {
              feedId,
              itemId: item_id,
              position,
              revision,
              kind: item_revisions.kind,
              policy,
              content: item_revisions.content,
              url,
            },
          ]
        : [],
    );
  },
};

/** All items of a version of a source, page by page. */
export async function allItems(
  api: SourcesApi,
  feedId: string,
  versionId: string,
): Promise<ItemRow[]> {
  const items: ItemRow[] = [];
  for (let offset = 0; ; offset += PAGE_SIZE) {
    const page = await api.items(feedId, versionId, offset, PAGE_SIZE);
    items.push(...page);
    if (page.length < PAGE_SIZE) return items;
  }
}

/** A version's items by policy, page by page, as a preview counts them (SRC-6). */
async function policyCounts(api: SourcesApi, versionId: string): Promise<Record<string, number>> {
  const counts: Record<string, number> = {};
  for (let offset = 0; ; offset += PAGE_SIZE) {
    const page = await api.policies(versionId, offset, PAGE_SIZE);
    for (const policy of page) counts[policy] = (counts[policy] ?? 0) + 1;
    if (page.length < PAGE_SIZE) return counts;
  }
}

/** Whether two rows, or lists of them, hold the same; both are built in the same order. */
function isSame(a: unknown, b: unknown): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

/**
 * Keeps the new sources from agents that wait (HOST-17) apart from the
 * user's sources, without their items (DEV-5): what their preview shows, the
 * items by policy counted again only for a new version, and whether this
 * device put them off (HOST-19). Those no longer waiting leave.
 */
async function keepWaiting(
  waiting: readonly WaitingSubscription[],
  api: SourcesApi,
  db: DeviceDb,
): Promise<void> {
  const rows: WaitingSourceRow[] = [];
  for (const source of waiting) {
    const local = await db.waitingSources.get(source.feedId);
    rows.push({
      ...source,
      policyCounts:
        local?.versionId === source.versionId
          ? local.policyCounts
          : await policyCounts(api, source.versionId),
      putOff: local?.putOff ?? false,
    });
  }
  if (isSame(rows, await db.waitingSources.bulkGet(rows.map((row) => row.feedId)))) {
    if ((await db.waitingSources.count()) === rows.length) return;
  }
  await db.transaction("rw", db.waitingSources, async () => {
    await db.waitingSources.clear();
    await db.waitingSources.bulkPut(rows);
  });
}

/** Asks the browser to keep the app's storage when space runs low (DEV-8). */
export async function keepStorage(
  storage: Pick<StorageManager, "persist" | "persisted"> | undefined = navigator.storage,
) {
  if (!storage?.persist) return;
  if (await storage.persisted()) return;
  await storage.persist();
}

/**
 * What a source's newest version brings, compared with the accepted copy on
 * the device (UPD-7). The comparison is kept with the source and made again
 * only when either version changes; its big changes count the cards as they
 * were then.
 */
async function updateOf(
  subscription: Subscription,
  local: SourceRow | undefined,
  accepted: () => Promise<readonly ItemRow[]>,
  api: SourcesApi,
  db: DeviceDb,
): Promise<PendingUpdate | null> {
  const newest = subscription.newestVersionId;
  if (newest === null || newest === subscription.versionId) return null;
  if (local?.versionId === subscription.versionId && local.update?.versionId === newest) {
    return local.update;
  }
  const items = await allItems(api, subscription.feedId, newest);
  const [cardIds, marked] = await Promise.all([
    db.cards.toCollection().primaryKeys(),
    readMarked(db),
  ]);
  return pendingUpdate(newest, await accepted(), items, new Set(cardIds), marked);
}

/**
 * Reads the user's subscriptions and brings the device in line with them
 * (DEV-5): downloads the items of every accepted version the device doesn't
 * have yet, deletes the sources the user no longer has with their items
 * (SRC-23), and keeps each source's pause, switch, last update, failure and
 * pending update (UPD-7). Each source's items are replaced in one
 * transaction, together with the source, so a session never sees half a
 * source (DEV-6). Sessions take their items when they start, so a download
 * never changes one (DEV-7). Cards and events stay, except those of a
 * removed hosted source (HOST-14). New sources from agents that wait are kept
 * apart, without items (HOST-17). Resolves to how many sources arrived.
 */
export async function downloadSources(
  api: SourcesApi = dataApi,
  db: DeviceDb = deviceDb(),
  keep: () => Promise<void> = keepStorage,
): Promise<number> {
  let arrived = 0;
  const { accepted: subscriptions, waiting } = await api.subscriptions();
  for (const subscription of subscriptions) {
    const local = await db.sources.get(subscription.feedId);
    const download = local?.versionId !== subscription.versionId;
    const items = download
      ? await allItems(api, subscription.feedId, subscription.versionId)
      : null;
    // Read only for an update to compare: thousands of items take a while (DEV-16).
    const accepted = async () =>
      items ?? (await db.items.where("feedId").equals(subscription.feedId).toArray());
    const row: SourceRow = {
      ...subscription,
      update: await updateOf(subscription, local, accepted, api, db),
      laterVersionId: local?.laterVersionId ?? null,
    };
    // Writing a source, even unchanged, makes the screens read everything again.
    if (!items && isSame(row, local)) continue;
    await db.transaction("rw", db.sources, db.items, async () => {
      if (items) {
        await db.items.where("feedId").equals(subscription.feedId).delete();
        await db.items.bulkAdd(items);
      }
      await db.sources.put(row);
    });
    if (items) arrived++;
  }

  // Sources removed on this device or another one leave with their items.
  const kept = new Set(subscriptions.map((subscription) => subscription.feedId));
  const gone = (await db.sources.toCollection().primaryKeys()).filter(
    (feedId) => !kept.has(feedId),
  );
  if (gone.length > 0) {
    await db.transaction("rw", db.sources, db.items, db.removedSources, async () => {
      // A hosted source is gone for good: its progress goes too (HOST-14).
      const files = (await db.sources.bulkGet(gone)).flatMap((row) =>
        row && row.url === null ? [{ feedId: row.feedId }] : [],
      );
      await db.removedSources.bulkPut(files);
      await db.items.where("feedId").anyOf(gone).delete();
      await db.sources.bulkDelete(gone);
    });
  }
  await forgetRemovedSources(db);
  await keepWaiting(waiting, api, db);

  if (arrived > 0) await keep();
  return arrived;
}

/**
 * Deletes the cards and events of every removed hosted source (HOST-14),
 * at every read: a session that ran during the removal keeps its cards
 * (DEV-7), and its ratings of them go at the next read.
 */
async function forgetRemovedSources(db: DeviceDb): Promise<void> {
  const removed = await db.removedSources.toCollection().primaryKeys();
  if (removed.length === 0) return;
  const events = [db.reviews, db.resurfaceEvents, db.resetEvents, db.studyEvents];
  await db.transaction(
    "rw",
    [db.cards, db.markEvents, db.marked, db.takenBack, ...events],
    async () => {
      for (const feedId of removed) {
        // A skill's ID starts with its feed's (KIND-7).
        const prefix = `${feedId}/`;
        await db.cards.where(":id").startsWith(prefix).delete();
        for (const table of events) await table.where("skillId").startsWith(prefix).delete();
        await forgetMarks(prefix, db);
      }
    },
  );
}

/**
 * Reads the subscriptions and downloads what is missing, one read at a time:
 * at start, when the app becomes visible again, back online, after an update
 * check and after the user changed a source (DEV-5). The items' files follow
 * in the background, without holding anything up (MEDIA-10).
 */
export const syncSources = oneAtATime(async () => {
  const db = deviceDb();
  const arrived = await noting("sources", db, () => downloadSources(dataApi, db));
  void syncMedia();
  return arrived;
});
