// What the source function keeps in a backend, and how it reaches it: the
// tables and functions of docs/architecture/data-model.md, as service_role.
import type { FeedCredit, StoredVersion, VersionItem } from "@notablia/feed";
import type { Validators } from "./fetch-feed.ts";
import type { MediaFile } from "./media.ts";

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
  /** The SHA-256 of each file the item uses; left out when it uses none (MEDIA-1). */
  media?: string[];
}

export interface VersionToStore {
  /** The normalized URL (SRC-7), or null for a file (HOST-15). */
  url: string | null;
  /** The user a file is stored for: a new hosted feed of theirs, or a new version of `feedId` (HOST-2, HOST-7). */
  owner?: string;
  feedId?: string;
  /** For a new hosted feed an agent wrote, which waits for its owner (HOST-6, HOST-17); a file's otherwise. */
  origin?: "agent";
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

/** A user's subscription to a feed they own: a source from a file, an agent or a repository (HOST-4 to HOST-7, MCP-13, UP-9). */
export interface HostedSource {
  subscriptionId: string;
  feedId: string;
  origin: "file" | "agent" | "repository";
  /** Null while an agent's new source waits to be added (HOST-17). */
  acceptedVersionId: string | null;
  /** The accepted version's content hash, null while the source waits. */
  contentHash: string | null;
  newestVersionId: string;
  newestContentHash: string;
  /** The newest version's title and author. */
  title: string;
  author: string | null;
  /** The newest version's learnable items by policy (SRC-6). */
  policyCounts: Record<string, number>;
  skippedCount: number;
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

/** What an upload did (UP-8, UP-10, UP-11), with its changes from the source's newest version until then. */
export interface StoredUpload {
  feedId: string;
  /**
   * `waits` for the user's review, while Update automatically is off;
   * `waits-to-be-added` for a source the user hasn't added yet (UP-13).
   */
  result: "added" | "updated" | "waits" | "waits-to-be-added" | "unchanged";
  changes: UpdateCounts;
}

/** Where the source function keeps feeds: the issuing backend, as service_role. */
export interface Store {
  /** Records a preview for the limit; false when the user already has `limit` in the last hour. */
  recordPreview(userId: string, limit: number): Promise<boolean>;
  /** Stores a version, makes it its feed's newest, and clears a failure (UPD-3, UPD-4). */
  storeVersion(version: VersionToStore): Promise<{ feedId: string; versionId: string }>;
  isSubscribed(userId: string, feedId: string): Promise<boolean>;
  /** The user's sources from files, agents and repositories, added or waiting. */
  hostedSources(userId: string): Promise<HostedSource[]>;
  /** Deletes what DATA-7 no longer keeps, files included. */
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

  /** The owner of the access token with this SHA-256, if it hasn't expired (MCP-10). */
  accessTokenOwner(tokenHash: string): Promise<string | null>;
  /** Records an agent's write for the limit; false when the user already has `limit` in the last hour (MCP-18). */
  recordAgentWrite(userId: string, limit: number): Promise<boolean>;
  /** A version's source fields and items, with their URLs, as an export reads them. */
  storedVersion(versionId: string): Promise<StoredVersion>;
  /**
   * Stores a new version of the owner's hosted feed `version.feedId` if its
   * newest version is still `baseVersionId`, and returns null otherwise (MCP-17).
   */
  storeNewerVersion(
    version: VersionToStore,
    baseVersionId: string,
  ): Promise<{ feedId: string; versionId: string } | null>;
  /** Deletes the user's waiting source with its feed; false if it isn't waiting or theirs (HOST-17). */
  discardWaitingSource(userId: string, feedId: string): Promise<boolean>;

  /** Those of these files the user has, with their sizes in bytes (UP-6). */
  userMedia(userId: string, hashes: readonly string[]): Promise<Map<string, number>>;
  /**
   * Stores a file the user sent (UP-7). `full` when their files that no
   * source uses yet would take more than `limit` bytes, `busy` while an
   * unused copy of it is being deleted.
   */
  storeMedia(userId: string, file: MediaFile, limit: number): Promise<"stored" | "full" | "busy">;
  /** A stored file's bytes, without asking whose it is: check `userMedia` first. */
  readMedia(sha256: string): Promise<Uint8Array>;
  /** Stores a repository's feed as a new source of `owner`, or as a version of `feedId` (UP-8). */
  storeUpload(version: VersionToStore & { owner: string }, review: boolean): Promise<StoredUpload>;
}
