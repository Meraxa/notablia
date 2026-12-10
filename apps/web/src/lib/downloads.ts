import { backend } from "./backend";
import { type DeviceDb, deviceDb, type ItemRow, type SourceRow } from "./db";

// Getting items onto the device (DEV-5 to DEV-8).
// docs/architecture/device-data.md, "Getting items onto the device".

/** The Data API returns at most this many rows per read. */
export const PAGE_SIZE = 1000;

/** What the download reads from the backend, as the signed-in user. */
export interface SourcesApi {
  /** The user's subscriptions with their accepted versions. */
  subscriptions(): Promise<SourceRow[]>;
  /** One page of a version's items, in feed order. */
  items(feedId: string, versionId: string, offset: number, limit: number): Promise<ItemRow[]>;
}

interface Problem {
  message: string;
}

function rows<T>(result: { data: unknown; error: Problem | null }): T[] {
  if (result.error) throw new Error(result.error.message);
  return (result.data ?? []) as T[];
}

interface SubscriptionRecord {
  feed_id: string;
  accepted_version_id: string;
  created_at: string;
  feeds: { url: string } | null;
  feed_versions: {
    title: string;
    author: string | null;
    homepage: string | null;
    item_count: number;
  } | null;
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

/** The Data API, read with the user's session (DATA-2, DATA-3). */
export const dataApi: SourcesApi = {
  async subscriptions() {
    const records = rows<SubscriptionRecord>(
      await backend()
        .from("subscriptions")
        .select(
          "feed_id, accepted_version_id, created_at, feeds(url), feed_versions(title, author, homepage, item_count)",
        )
        .order("created_at"),
    );
    return records.flatMap(({ feed_id, accepted_version_id, created_at, feeds, feed_versions }) =>
      feeds && feed_versions
        ? [
            {
              feedId: feed_id,
              url: feeds.url,
              versionId: accepted_version_id,
              title: feed_versions.title,
              author: feed_versions.author,
              homepage: feed_versions.homepage,
              itemCount: feed_versions.item_count,
              addedAt: new Date(created_at),
            },
          ]
        : [],
    );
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

async function allItems(api: SourcesApi, source: SourceRow): Promise<ItemRow[]> {
  const items: ItemRow[] = [];
  for (let offset = 0; ; offset += PAGE_SIZE) {
    const page = await api.items(source.feedId, source.versionId, offset, PAGE_SIZE);
    items.push(...page);
    if (page.length < PAGE_SIZE) return items;
  }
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
 * Downloads the items of every accepted version the device doesn't have yet
 * (DEV-5). Each source's items are replaced in one transaction, together with
 * the source, so a session never sees half a source (DEV-6). Sessions take
 * their items when they start, so a download never changes one (DEV-7).
 * Resolves to how many sources arrived.
 */
export async function downloadSources(
  api: SourcesApi = dataApi,
  db: DeviceDb = deviceDb(),
  keep: () => Promise<void> = keepStorage,
): Promise<number> {
  let arrived = 0;
  for (const source of await api.subscriptions()) {
    const local = await db.sources.get(source.feedId);
    if (local?.versionId === source.versionId) continue;
    const items = await allItems(api, source);
    await db.transaction("rw", db.sources, db.items, async () => {
      await db.items.where("feedId").equals(source.feedId).delete();
      await db.items.bulkAdd(items);
      await db.sources.put(source);
    });
    arrived++;
  }
  if (arrived > 0) await keep();
  return arrived;
}

/**
 * Runs `run` one at a time. A call while it runs starts one more run once it
 * is done, so that run sees what changed meanwhile, such as a source that
 * was just added; calls during that wait share it.
 */
export function oneAtATime(run: () => Promise<number>): () => Promise<number> {
  let running: Promise<number> | undefined;
  let waiting: Promise<number> | undefined;
  const start = (): Promise<number> => {
    if (!running) {
      running = run().finally(() => {
        running = undefined;
      });
      return running;
    }
    waiting ??= running
      .catch(() => 0)
      .then(() => {
        waiting = undefined;
        return start();
      });
    return waiting;
  };
  return start;
}

/** Downloads what is missing: at start, back online and after adding a source (DEV-5). */
export const syncSources = oneAtATime(() => downloadSources());
