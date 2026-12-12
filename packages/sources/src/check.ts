// An update check: fetch the user's feeds that are due, store their new
// versions, and accept what needs no decision.
// docs/architecture/content-updates.md (UPD-1 to UPD-6, UPD-13, UPD-17)
import { compareVersions, isSilent, READER } from "@notablia/feed";
import { TIMEOUT_MS } from "./fetch-feed.ts";
import { type FetchFeed, type ReadError, readFeed } from "./read-feed.ts";
import type { FeedToCheck, Store } from "./store.ts";
import { type FetchPolicy, parseFeedUrl, STRICT } from "./url.ts";

/** UPD-24: a user's checks run at most this often. */
export const CHECK_EVERY_SECONDS = 60;

/** UPD-2: feeds fetched at a time. */
export const CHECK_BATCH = 4;
/**
 * UPD-2: how long a check fetches. A batch starts only while a whole fetch
 * (SRC-4) still fits, so the check answers after about 20 seconds at most,
 * and the comparisons and the cleanup fit in the function's 30 seconds.
 */
export const CHECK_FETCH_BUDGET_MS = 20_000;

export interface CheckDeps {
  store: Store;
  fetchFeed: FetchFeed;
  policy?: FetchPolicy;
  /** Milliseconds since some fixed moment; stubbed in tests. */
  now?: () => number;
  log?: (message: string, error: unknown) => void;
}

/** What a check did, for the logs and the tests. */
export interface CheckSummary {
  fetched: number;
  stored: number;
  unchanged: number;
  failed: number;
  accepted: number;
}

/** Checks the user's sources for updates (UPD-1 to UPD-6, UPD-17). */
export async function checkSources(userId: string, deps: CheckDeps): Promise<CheckSummary> {
  const { store, now = () => performance.now(), log = console.error } = deps;
  const summary: CheckSummary = { fetched: 0, stored: 0, unchanged: 0, failed: 0, accepted: 0 };

  const start = now();
  while (now() - start + TIMEOUT_MS <= CHECK_FETCH_BUDGET_MS) {
    const batch = await store.feedsToCheck(userId, READER, CHECK_BATCH);
    if (batch.length === 0) break;
    await Promise.all(batch.map((feed) => checkFeed(feed, deps, summary, log)));
  }

  for (const subscription of await store.pendingSubscriptions(userId)) {
    try {
      const comparison = compareVersions(
        await store.versionItems(subscription.acceptedVersionId),
        await store.versionItems(subscription.newestVersionId),
      );
      const silent = isSilent(comparison);
      if (!silent && !subscription.autoUpdate) continue;
      // UPD-6: a silent version records no update; UPD-17: an automatic one
      // records its counts, and starts nothing over.
      const counts = silent
        ? null
        : {
            added: comparison.added.length,
            changed: comparison.changed.length,
            removed: comparison.removed.length,
          };
      const accepted = await store.acceptVersion(
        subscription.subscriptionId,
        subscription.acceptedVersionId,
        subscription.newestVersionId,
        counts,
      );
      if (accepted) summary.accepted++;
    } catch (error) {
      log("accepting an update failed", error);
    }
  }

  try {
    await store.deleteUnusedFeedData();
  } catch (error) {
    log("deleting unused feed data failed", error);
  }
  return summary;
}

async function checkFeed(
  feed: FeedToCheck,
  { store, fetchFeed, policy = STRICT }: CheckDeps,
  summary: CheckSummary,
  log: (message: string, error: unknown) => void,
): Promise<void> {
  summary.fetched++;
  try {
    const url = parseFeedUrl(feed.url, policy);
    const read: Awaited<ReturnType<typeof readFeed>> = url
      ? await readFeed(url, feed.url, fetchFeed, feed.validators)
      : { ok: false, error: "not-reachable", detail: "The address isn't valid." };
    if (!read.ok) {
      const { ok: _ok, ...error } = read;
      await store.recordFetch(feed.feedId, describeFailure(error));
      summary.failed++;
    } else if (read.notModified) {
      await store.recordFetch(feed.feedId, null);
      summary.unchanged++;
    } else {
      await store.storeVersion(read.version);
      summary.stored++;
    }
  } catch (error) {
    // One feed's trouble doesn't stop the others; it is due again in an hour.
    log(`checking ${feed.url} failed`, error);
  }
}

/**
 * The failure as `feeds.fetch_error` keeps it: the error code and its detail,
 * as JSON, which the app turns into the words of SRC-13 to SRC-17 (UPD-23).
 */
export function describeFailure(error: ReadError): string {
  return JSON.stringify(error);
}
