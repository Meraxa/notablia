// A preview: fetch and check a feed, store its version, and say what it holds
// (SRC-6, SRC-8, SRC-12 to SRC-18).
// docs/architecture/sources.md, "How a source is added"
import { checkFeed, kindOf, READER } from "@notablia/feed";
import type { FetchResult } from "./fetch-feed.ts";
import { type FetchPolicy, normalizeFeedUrl, parseFeedUrl, STRICT } from "./url.ts";

/** SRC-5 */
export const PREVIEWS_PER_HOUR = 30;

/** A learnable item as the store keeps it (data-model.md, item_revisions and feed_version_items). */
export interface StoredItem {
  item_id: string;
  position: number;
  revision: string;
  kind: string;
  /** The kind's content: exactly the fields its revision covers (KIND-3). */
  content: Record<string, unknown>;
  policy: string;
  url: string | null;
}

export interface VersionToStore {
  url: string;
  contentHash: string;
  /** READER of @notablia/feed (DATA-5). */
  reader: number;
  format: number;
  title: string;
  author: string | null;
  homepage: string | null;
  language: string;
  skippedCount: number;
  items: StoredItem[];
}

/** Where the source function keeps feeds: the issuing backend, as service_role. */
export interface Store {
  /** Records a preview for the limit; false when the user already has `limit` in the last hour. */
  recordPreview(userId: string, limit: number): Promise<boolean>;
  storeVersion(version: VersionToStore): Promise<{ feedId: string; versionId: string }>;
  isSubscribed(userId: string, feedId: string): Promise<boolean>;
}

export interface Preview {
  feedId: string;
  versionId: string;
  url: string;
  title: string;
  author: string | null;
  homepage: string | null;
  itemCount: number;
  /** The learnable items by policy, such as { memorize: 13, resurface: 3 } (SRC-6). */
  policyCounts: Record<string, number>;
  skippedCount: number;
  alreadySubscribed: boolean;
}

export type PreviewError =
  | { error: "invalid-url" }
  | { error: "rate-limited" }
  | { error: "not-reachable"; detail: string }
  | { error: "not-a-feed" }
  | { error: "invalid"; detail: string }
  | { error: "newer-format" }
  | { error: "too-big" };

export type PreviewResult = ({ ok: true } & Preview) | ({ ok: false } & PreviewError);

export interface PreviewDeps {
  store: Store;
  fetchFeed: (url: URL) => Promise<FetchResult>;
  policy?: FetchPolicy;
}

export async function previewSource(
  userId: string,
  input: unknown,
  { store, fetchFeed, policy = STRICT }: PreviewDeps,
): Promise<PreviewResult> {
  const url = parseFeedUrl(input, policy);
  if (!url) return { ok: false, error: "invalid-url" };
  if (!(await store.recordPreview(userId, PREVIEWS_PER_HOUR))) {
    return { ok: false, error: "rate-limited" };
  }

  const fetched = await fetchFeed(url);
  if (!fetched.ok) {
    return fetched.kind === "too-big"
      ? { ok: false, error: "too-big" }
      : { ok: false, error: "not-reachable", detail: fetched.reason };
  }

  let json: unknown;
  try {
    json = JSON.parse(fetched.body.replace(/^﻿/, ""));
  } catch {
    return { ok: false, error: "not-a-feed" };
  }
  const checked = await checkFeed(json);
  if (!checked.ok) {
    const { problem } = checked;
    switch (problem.kind) {
      case "not-a-feed":
      case "newer-format":
      case "too-big":
        return { ok: false, error: problem.kind };
      case "invalid":
        return { ok: false, error: "invalid", detail: problem.message };
    }
  }

  const { feed, learnable, skipped, contentHash } = checked;
  // The URL the user entered identifies the source, not where redirects led.
  const normalized = normalizeFeedUrl(url);
  const { feedId, versionId } = await store.storeVersion({
    url: normalized,
    contentHash,
    reader: READER,
    format: feed.format,
    title: feed.source.title,
    author: feed.source.author ?? null,
    homepage: feed.source.homepage ?? null,
    language: feed.source.language,
    skippedCount: skipped,
    items: learnable.map((item, position) => ({
      item_id: item.id,
      position,
      revision: item.revision,
      kind: item.kind,
      // checkFeed returns only items of kinds it knows.
      content: kindOf(item.kind)?.content(item) ?? {},
      policy: item.policy,
      url: item.url ?? null,
    })),
  });

  return {
    ok: true,
    feedId,
    versionId,
    url: normalized,
    title: feed.source.title,
    author: feed.source.author ?? null,
    homepage: feed.source.homepage ?? null,
    itemCount: learnable.length,
    policyCounts: countByPolicy(learnable),
    skippedCount: skipped,
    alreadySubscribed: await store.isSubscribed(userId, feedId),
  };
}

/** How many items have each policy (SRC-6). */
function countByPolicy(items: readonly { policy: string }[]): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const { policy } of items) counts[policy] = (counts[policy] ?? 0) + 1;
  return counts;
}
