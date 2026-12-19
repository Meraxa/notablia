// What the source function keeps in a backend, and how it reaches it: the
// tables and functions of docs/architecture/data-model.md, as service_role.
import type { FeedCredit, VersionItem } from "@notablia/feed";
import type { Validators } from "./fetch-feed.ts";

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
  /** The normalized URL (SRC-7), or null for a file (HOST-15). */
  url: string | null;
  /** The user a file is stored for: a new hosted feed of theirs, or a new version of `feedId` (HOST-2, HOST-7). */
  owner?: string;
  feedId?: string;
  contentHash: string;
  /** READER of @notablia/feed (DATA-5). */
  reader: number;
  format: number;
  title: string;
  author: string | null;
  homepage: string | null;
  language: string;
  description: string | null;
  /** An SPDX license identifier (FEED-14). */
  license: string | null;
  /** The works the source is based on (FEED-15). */
  credits: FeedCredit[] | null;
  skippedCount: number;
  items: StoredItem[];
  /** The fetch's validators, for the next update check (UPD-3). */
  validators: Validators;
}

/** A user's subscription to a feed they own: a source from a file (HOST-4, HOST-5, HOST-7). */
export interface HostedSource {
  subscriptionId: string;
  feedId: string;
  acceptedVersionId: string;
  /** The accepted version's content hash. */
  contentHash: string;
}

/** A feed an update check fetches (UPD-2). */
export interface FeedToCheck {
  feedId: string;
  /** The normalized URL the feed is stored under (SRC-7). */
  url: string;
  validators: Validators;
}

/** A subscription whose feed has a newer version than the accepted copy (UPD-7). */
export interface PendingSubscription {
  subscriptionId: string;
  autoUpdate: boolean;
  acceptedVersionId: string;
  newestVersionId: string;
}

/** The counts an accepted update records on its subscription (UPD-13). */
export interface UpdateCounts {
  added: number;
  changed: number;
  removed: number;
}

/** Where the source function keeps feeds: the issuing backend, as service_role. */
export interface Store {
  /** Records a preview for the limit; false when the user already has `limit` in the last hour. */
  recordPreview(userId: string, limit: number): Promise<boolean>;
  /** Stores a version, makes it its feed's newest, and clears a failure (UPD-3, UPD-4). */
  storeVersion(version: VersionToStore): Promise<{ feedId: string; versionId: string }>;
  isSubscribed(userId: string, feedId: string): Promise<boolean>;
  /** The user's sources from files. */
  hostedSources(userId: string): Promise<HostedSource[]>;
  /** Deletes what DATA-7 no longer keeps. */
  deleteUnusedFeedData(): Promise<void>;

  /** Records a check for the limit; false when the user's last check began less than `seconds` ago (UPD-24). */
  recordCheck(userId: string, seconds: number): Promise<boolean>;
  /** Claims up to `limit` of the user's feeds that are due a fetch (UPD-2). */
  feedsToCheck(userId: string, reader: number, limit: number): Promise<FeedToCheck[]>;
  /** Records a fetch that stored nothing: unchanged (`null`) or failed with a reason (UPD-3, UPD-4). */
  recordFetch(feedId: string, error: string | null): Promise<void>;
  /** The user's subscriptions whose feed's newest version isn't the accepted copy. */
  pendingSubscriptions(userId: string): Promise<PendingSubscription[]>;
  /** A version's items, in feed order, as the comparison takes them. */
  versionItems(versionId: string): Promise<VersionItem[]>;
  /**
   * Accepts `to` for a subscription that still accepts `from` (UPD-12), and
   * records the update's counts, or leaves the last update as it was when
   * `counts` is null. Returns whether it changed the subscription.
   */
  acceptVersion(
    subscriptionId: string,
    from: string,
    to: string,
    counts: UpdateCounts | null,
  ): Promise<boolean>;
}
