// Reading a feed: fetch it, check it, and turn it into the version the store
// keeps. A preview and an update check read feeds the same way.
// docs/architecture/sources.md and content-updates.md (UPD-3)
import { checkFeed, kindOf, READER } from "@notablia/feed";
import type { FetchResult, Validators } from "./fetch-feed.ts";
import type { VersionToStore } from "./store.ts";

/** Fetches a feed, conditionally when it gets validators. */
export type FetchFeed = (url: URL, validators?: Validators) => Promise<FetchResult>;

/** Why a feed can't be read (SRC-13 to SRC-17). */
export type ReadError =
  | { error: "not-reachable"; detail: string }
  | { error: "not-a-feed" }
  | { error: "invalid"; detail: string }
  | { error: "newer-format" }
  | { error: "too-big" };

export type ReadResult =
  | { ok: true; notModified: true }
  | {
      ok: true;
      notModified?: false;
      version: VersionToStore;
      /** The learnable items by policy, such as { memorize: 13, resurface: 3 } (SRC-6). */
      policyCounts: Record<string, number>;
    }
  | ({ ok: false } & ReadError);

/**
 * Reads the feed at `url` and describes the version to store under
 * `storedUrl`, the normalized URL that identifies the source (SRC-7).
 */
export async function readFeed(
  url: URL,
  storedUrl: string,
  fetchFeed: FetchFeed,
  validators?: Validators,
): Promise<ReadResult> {
  const fetched = await fetchFeed(url, validators);
  if (!fetched.ok) {
    return fetched.kind === "too-big"
      ? { ok: false, error: "too-big" }
      : { ok: false, error: "not-reachable", detail: fetched.reason };
  }
  if (fetched.notModified) return { ok: true, notModified: true };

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
  return {
    ok: true,
    version: {
      url: storedUrl,
      contentHash,
      reader: READER,
      format: feed.format,
      title: feed.source.title,
      author: feed.source.author ?? null,
      homepage: feed.source.homepage ?? null,
      language: feed.source.language,
      description: feed.source.description ?? null,
      license: feed.source.license ?? null,
      credits: feed.source.credits ?? null,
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
      validators: fetched.validators,
    },
    policyCounts: countByPolicy(learnable),
  };
}

/** How many items have each policy (SRC-6). */
function countByPolicy(items: readonly { policy: string }[]): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const { policy } of items) counts[policy] = (counts[policy] ?? 0) + 1;
  return counts;
}
