// The store on a backend's Data API, as service_role: the database functions
// of data-model.md, "Functions", and one read of `subscriptions`.
// The caller passes a client; this file holds no AWS code.
import type { Store } from "./preview.ts";

interface DataApiError {
  message: string;
  code?: string;
}

interface DataApiResult {
  data: unknown;
  error: DataApiError | null;
}

/** What the store needs from a backend client. */
export interface DataApiClient {
  rpc(fn: string, args: Record<string, unknown>): PromiseLike<DataApiResult>;
  /** The rows of `table` whose columns equal the given values. */
  selectWhere(
    table: string,
    columns: string,
    equal: Record<string, string>,
  ): PromiseLike<DataApiResult>;
}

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

export function dataApiStore(client: DataApiClient): Store {
  return {
    async recordPreview(userId, limit) {
      const recorded = await call(
        "record_source_preview",
        client.rpc("record_source_preview", { p_owner: userId, p_limit: limit }),
      );
      return recorded === true;
    },

    async storeVersion(version) {
      const rows = await call(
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
          p_skipped_count: version.skippedCount,
          p_items: version.items,
        }),
      );
      const [row] = (Array.isArray(rows) ? rows : [rows]) as Array<{
        feed_id?: string;
        version_id?: string;
      }>;
      if (!row?.feed_id || !row.version_id) {
        throw new Error("store_feed_version returned no IDs");
      }
      return { feedId: row.feed_id, versionId: row.version_id };
    },

    async isSubscribed(userId, feedId) {
      const rows = await call(
        "subscriptions",
        client.selectWhere("subscriptions", "id", { owner_id: userId, feed_id: feedId }),
      );
      return Array.isArray(rows) && rows.length > 0;
    },
  };
}
