// A preview: fetch and check a feed, store its version, and say what it holds
// (SRC-6, SRC-8, SRC-12 to SRC-18).
// docs/architecture/sources.md, "How a source is added"
import type { FeedCredit } from "@notablia/feed";
import { type DescribedVersion, type FetchFeed, type ReadError, readFeed } from "./read-feed.ts";
import type { Store } from "./store.ts";
import { type FetchPolicy, normalizeFeedUrl, parseFeedUrl, STRICT } from "./url.ts";

/** SRC-5 */
export const PREVIEWS_PER_HOUR = 30;

export interface Preview {
  feedId: string;
  versionId: string;
  /** The normalized URL (SRC-7), or null for a file (HOST-2). */
  url: string | null;
  title: string;
  author: string | null;
  homepage: string | null;
  description: string | null;
  /** An SPDX license identifier (FEED-14). */
  license: string | null;
  /** The works the source is based on (FEED-15). */
  credits: FeedCredit[] | null;
  itemCount: number;
  /** The learnable items by policy, such as { memorize: 13, resurface: 3 } (SRC-6). */
  policyCounts: Record<string, number>;
  skippedCount: number;
  alreadySubscribed: boolean;
}

export type PreviewError = { error: "invalid-url" } | { error: "rate-limited" } | ReadError;

export type PreviewResult = ({ ok: true } & Preview) | ({ ok: false } & PreviewError);

export interface PreviewDeps {
  store: Store;
  fetchFeed: FetchFeed;
  policy?: FetchPolicy;
  log?: (message: string, error: unknown) => void;
}

export async function previewSource(
  userId: string,
  input: unknown,
  { store, fetchFeed, policy = STRICT, log = console.error }: PreviewDeps,
): Promise<PreviewResult> {
  const url = parseFeedUrl(input, policy);
  if (!url) return { ok: false, error: "invalid-url" };
  if (!(await store.recordPreview(userId, PREVIEWS_PER_HOUR))) {
    return { ok: false, error: "rate-limited" };
  }

  // The URL the user entered identifies the source, not where redirects led.
  const normalized = normalizeFeedUrl(url);
  const read = await readFeed(url, normalized, fetchFeed);
  if (!read.ok) {
    const { ok: _ok, ...error } = read;
    return { ok: false, ...error };
  }
  if (read.notModified) throw new Error("a preview fetches unconditionally");

  const { version } = read;
  const { feedId, versionId } = await store.storeVersion(version);
  try {
    await store.deleteUnusedFeedData();
  } catch (error) {
    // The cleanup runs again with the next preview or check (DATA-7).
    log("deleting unused feed data failed", error);
  }

  return {
    ok: true,
    ...describePreview({ feedId, versionId }, read, await store.isSubscribed(userId, feedId)),
  };
}

/** What a preview says about a stored version (SRC-6). */
export function describePreview(
  ids: { feedId: string; versionId: string },
  { version, policyCounts }: DescribedVersion,
  alreadySubscribed: boolean,
): Preview {
  return {
    ...ids,
    url: version.url,
    title: version.title,
    author: version.author,
    homepage: version.homepage,
    description: version.description,
    license: version.license,
    credits: version.credits,
    itemCount: version.items.length,
    policyCounts,
    skippedCount: version.skippedCount,
    alreadySubscribed,
  };
}
