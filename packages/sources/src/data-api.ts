// The store on a backend's Data API, as service_role: the database functions
// of data-model.md, "Functions", and reads and writes of `subscriptions`.
// The caller passes a client; this file holds no AWS code.
import type { StoredVersion, VersionItem } from "@notablia/feed";
import type { Store, VersionToStore } from "./store.ts";

interface DataApiError {
  message: string;
  code?: string;
}

interface DataApiResult {
  data: unknown;
  error: DataApiError | null;
}

export interface SelectOptions {
  /** A column to sort by, ascending. */
  order?: string;
  /** The rows from `from` to `to`, both included, of the sorted result. */
  range?: [from: number, to: number];
}

/** What the store needs from a backend client. */
export interface DataApiClient {
  rpc(fn: string, args: Record<string, unknown>): PromiseLike<DataApiResult>;
  /** The rows of `table` whose columns equal the given values. */
  selectWhere(
    table: string,
    columns: string,
    equal: Record<string, string>,
    options?: SelectOptions,
  ): PromiseLike<DataApiResult>;
  /** Updates the rows of `table` whose columns equal the given values, and returns them. */
  updateWhere(
    table: string,
    values: Record<string, unknown>,
    equal: Record<string, string>,
  ): PromiseLike<DataApiResult>;
}

/** The Data API's code for a function the backend doesn't have. */
const MISSING_FUNCTION = "PGRST202";

/** The Data API returns at most this many rows a request. */
export const PAGE_SIZE = 1000;

class DataApiStoreError extends Error {
  constructor(what: string, error: DataApiError) {
    super(`${what}: ${error.code ?? ""} ${error.message}`);
  }
}

async function call(what: string, request: PromiseLike<DataApiResult>): Promise<unknown> {
  const { data, error } = await request;
  if (error) throw new DataApiStoreError(what, error);
  return data;
}

function rows<T>(data: unknown): T[] {
  if (Array.isArray(data)) return data as T[];
  return data === null || data === undefined ? [] : [data as T];
}

/** An embedded row comes as an object, or as a list of one. */
function one<T>(value: T | T[] | null | undefined): T | undefined {
  return Array.isArray(value) ? value[0] : (value ?? undefined);
}

type ItemRow = {
  item_id: string;
  policy: string;
  url: string | null;
  revision: string;
  item_revisions:
    | { kind: string; content: Record<string, unknown> }
    | Array<{ kind: string; content: Record<string, unknown> }>;
};

export function dataApiStore(client: DataApiClient): Store {
  /**
   * Calls store_feed_version; returns the IDs, or null when a base version
   * was given and is no longer the feed's newest (MCP-17).
   */
  async function store(version: VersionToStore, baseVersionId?: string) {
    const result = await call(
      "store_feed_version",
      client.rpc("store_feed_version", {
        p_url: version.url,
        p_content_hash: version.contentHash,
        p_reader: version.reader,
        p_format: version.format,
        p_title: version.title,
        p_author: version.author,
        p_homepage: version.homepage,
        p_language: version.language,
        p_description: version.description,
        p_license: version.license,
        p_credits: version.credits,
        p_skipped_count: version.skippedCount,
        p_items: version.items,
        p_etag: version.validators.etag,
        p_last_modified: version.validators.lastModified,
        // Only for hosted feeds: a backend without them keeps taking feeds
        // with an address until its next deployment (sources.md).
        ...(version.owner === undefined ? {} : { p_owner: version.owner }),
        ...(version.feedId === undefined ? {} : { p_feed_id: version.feedId }),
        ...(version.origin === undefined ? {} : { p_origin: version.origin }),
        ...(baseVersionId === undefined ? {} : { p_base_version: baseVersionId }),
      }),
    );
    const [row] = rows<{ feed_id?: string; version_id?: string }>(result);
    if (!row && baseVersionId !== undefined) return null;
    if (!row?.feed_id || !row.version_id) {
      throw new Error("store_feed_version returned no IDs");
    }
    return { feedId: row.feed_id, versionId: row.version_id };
  }

  /** A version's items in feed order, a page at a time. */
  async function itemRows(versionId: string): Promise<ItemRow[]> {
    const items: ItemRow[] = [];
    for (let from = 0; ; from += PAGE_SIZE) {
      const page = rows<ItemRow>(
        await call(
          "feed_version_items",
          client.selectWhere(
            "feed_version_items",
            "item_id, policy, url, revision, item_revisions(kind, content)",
            { version_id: versionId },
            { order: "position", range: [from, from + PAGE_SIZE - 1] },
          ),
        ),
      );
      items.push(...page);
      if (page.length < PAGE_SIZE) return items;
    }
  }

  function revisionOf(row: ItemRow) {
    const revision = one(row.item_revisions);
    if (!revision) throw new Error(`item revision ${row.revision} is missing`);
    return revision;
  }

  return {
    async recordPreview(userId, limit) {
      const recorded = await call(
        "record_source_preview",
        client.rpc("record_source_preview", { p_owner: userId, p_limit: limit }),
      );
      return recorded === true;
    },

    async storeVersion(version) {
      const stored = await store(version);
      if (!stored) throw new Error("store_feed_version returned no IDs");
      return stored;
    },

    storeNewerVersion: (version, baseVersionId) => store(version, baseVersionId),

    async isSubscribed(userId, feedId) {
      const found = await call(
        "subscriptions",
        client.selectWhere("subscriptions", "id", { owner_id: userId, feed_id: feedId }),
      );
      return rows(found).length > 0;
    },

    async hostedSources(userId) {
      const found = await call("hosted_sources", client.rpc("hosted_sources", { p_owner: userId }));
      return rows<{
        subscription_id: string;
        feed_id: string;
        origin: "file" | "agent";
        accepted_version_id: string | null;
        content_hash: string | null;
        newest_version_id: string;
        newest_content_hash: string;
        title: string;
        author: string | null;
        skipped_count: number;
        policy_counts: Record<string, number>;
      }>(found).map((row) => ({
        subscriptionId: row.subscription_id,
        feedId: row.feed_id,
        origin: row.origin,
        acceptedVersionId: row.accepted_version_id,
        contentHash: row.content_hash,
        newestVersionId: row.newest_version_id,
        newestContentHash: row.newest_content_hash,
        title: row.title,
        author: row.author,
        policyCounts: row.policy_counts,
        skippedCount: row.skipped_count,
      }));
    },

    async deleteUnusedFeedData() {
      await call("delete_unused_feed_data", client.rpc("delete_unused_feed_data", {}));
    },

    async recordCheck(userId, seconds) {
      const { data, error } = await client.rpc("record_source_check", {
        p_owner: userId,
        p_seconds: seconds,
      });
      // One function serves every backend (sources.md), and a backend gets
      // the limit's migration with its next deployment: until then, checks
      // run as they did before UPD-24.
      if (error?.code === MISSING_FUNCTION) return true;
      if (error) throw new DataApiStoreError("record_source_check", error);
      return data === true;
    },

    async feedsToCheck(userId, reader, limit) {
      const due = await call(
        "feeds_to_check",
        client.rpc("feeds_to_check", { p_owner: userId, p_reader: reader, p_limit: limit }),
      );
      return rows<{
        feed_id: string;
        url: string;
        etag: string | null;
        last_modified: string | null;
      }>(due).map((row) => ({
        feedId: row.feed_id,
        url: row.url,
        validators: { etag: row.etag, lastModified: row.last_modified },
      }));
    },

    async recordFetch(feedId, error) {
      await call(
        "record_feed_fetch",
        client.rpc("record_feed_fetch", { p_feed_id: feedId, p_error: error }),
      );
    },

    async pendingSubscriptions(userId) {
      type Row = {
        id: string;
        auto_update: boolean;
        accepted_version_id: string | null;
        feeds: { newest_version_id: string | null } | Array<{ newest_version_id: string | null }>;
      };
      const found = await call(
        "subscriptions",
        client.selectWhere(
          "subscriptions",
          "id, auto_update, accepted_version_id, feeds(newest_version_id)",
          { owner_id: userId },
        ),
      );
      return rows<Row>(found).flatMap((row) => {
        const newest = one(row.feeds)?.newest_version_id;
        const accepted = row.accepted_version_id;
        // A waiting source isn't the user's yet, so it has no update (HOST-17).
        if (!newest || accepted === null || newest === accepted) return [];
        return [
          {
            subscriptionId: row.id,
            autoUpdate: row.auto_update,
            acceptedVersionId: accepted,
            newestVersionId: newest,
          },
        ];
      });
    },

    async versionItems(versionId): Promise<VersionItem[]> {
      return (await itemRows(versionId)).map((row) => {
        const { kind, content } = revisionOf(row);
        return { id: row.item_id, kind, policy: row.policy, revision: row.revision, content };
      });
    },

    async storedVersion(versionId): Promise<StoredVersion> {
      type Row = StoredVersion["source"] & { format: number };
      const [found] = rows<Row>(
        await call(
          "feed_versions",
          client.selectWhere(
            "feed_versions",
            "format, title, author, homepage, language, description, license, credits",
            { id: versionId },
          ),
        ),
      );
      if (!found) throw new Error(`version ${versionId} is missing`);
      const { format, ...source } = found;
      return {
        format,
        source,
        items: (await itemRows(versionId)).map((row) => {
          const { kind, content } = revisionOf(row);
          return {
            id: row.item_id,
            kind,
            policy: row.policy,
            url: row.url,
            revision: row.revision,
            content,
          };
        }),
      };
    },

    async accessTokenOwner(tokenHash) {
      const owner = await call(
        "access_token_owner",
        client.rpc("access_token_owner", { p_hash: tokenHash }),
      );
      return typeof owner === "string" ? owner : null;
    },

    async recordAgentWrite(userId, limit) {
      const recorded = await call(
        "record_agent_write",
        client.rpc("record_agent_write", { p_owner: userId, p_limit: limit }),
      );
      return recorded === true;
    },

    async discardWaitingSource(userId, feedId) {
      const discarded = await call(
        "discard_waiting_source",
        client.rpc("discard_waiting_source", { p_owner: userId, p_feed: feedId }),
      );
      return discarded === true;
    },

    async acceptVersion(subscriptionId, from, to, counts) {
      const values: Record<string, unknown> = { accepted_version_id: to };
      if (counts) {
        values.updated_at = new Date().toISOString();
        values.updated_new = counts.added;
        values.updated_changed = counts.changed;
        values.updated_removed = counts.removed;
      }
      const changed = await call(
        "subscriptions",
        client.updateWhere("subscriptions", values, {
          id: subscriptionId,
          accepted_version_id: from,
        }),
      );
      return rows(changed).length > 0;
    },
  };
}
