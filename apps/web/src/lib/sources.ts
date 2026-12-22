import type { FeedCredit } from "@notablia/feed";
import { backend } from "./backend";
import { type DeviceDb, deviceDb, PAUSED_INDEFINITELY } from "./db";

// Adding a source: the preview from the source function and the subscription
// through the Data API (docs/architecture/sources.md, "How adding a source works").

const TIMEOUT_MS = 30_000;

/** What the source function found at an address or in a file (SRC-6, SRC-8, HOST-2). */
export interface SourcePreview {
  feedId: string;
  versionId: string;
  /** The normalized address, or null for a file. */
  url: string | null;
  title: string;
  author: string | null;
  homepage: string | null;
  description: string | null;
  /** An SPDX license identifier (FEED-14). */
  license: string | null;
  /** The works the source is based on (FEED-15). */
  credits: readonly FeedCredit[] | null;
  /** Items that can be learned. */
  itemCount: number;
  /** The items that can be learned, by policy (SRC-6). */
  policyCounts: Readonly<Record<string, number>>;
  /** Items left out of learning (FEED-5). */
  skippedCount: number;
  alreadySubscribed: boolean;
  /** For a new version of a source from a file: whether it was accepted at once (HOST-8). */
  accepted?: boolean;
}

/**
 * Why a preview failed: the source function's error codes (SRC-12 to SRC-18,
 * HOST-4), and `failed` for SRC-19.
 */
export type PreviewFailure =
  | {
      error:
        | "invalid-url"
        | "not-a-feed"
        | "newer-format"
        | "too-big"
        | "rate-limited"
        | "too-many-files"
        | "failed";
    }
  | { error: "not-reachable" | "invalid"; detail: string };

export type PreviewResult = { ok: true; preview: SourcePreview } | ({ ok: false } & PreviewFailure);

const KNOWN = new Set([
  "invalid-url",
  "not-a-feed",
  "newer-format",
  "too-big",
  "rate-limited",
  "too-many-files",
]);
const WITH_DETAIL = new Set(["not-reachable", "invalid"]);

function failure(body: unknown): PreviewFailure {
  const { error, detail } = (body ?? {}) as { error?: unknown; detail?: unknown };
  if (typeof error === "string" && WITH_DETAIL.has(error) && typeof detail === "string") {
    return { error: error as "not-reachable" | "invalid", detail };
  }
  if (typeof error === "string" && KNOWN.has(error)) {
    return { error: error as "invalid-url" };
  }
  return { error: "failed" };
}

/**
 * An endpoint of the source function. Its address may end in a slash, as the
 * function URL in the NotabliaSources stack's output does.
 */
export function sourcesEndpoint(
  path: `/${string}`,
  base: string = import.meta.env.VITE_SOURCES_URL,
): string {
  return `${base.replace(/\/+$/, "")}${path}`;
}

/** Asks the source function for a preview of the feed at `url`, with the user's token (SRC-1). */
export async function previewSource(
  url: string,
  send: typeof fetch = (input, init) => globalThis.fetch(input, init),
): Promise<PreviewResult> {
  try {
    const { data } = await backend().auth.token();
    if (!data?.token) return { ok: false, error: "failed" };
    const response = await send(sourcesEndpoint("/preview"), {
      method: "POST",
      headers: { authorization: `Bearer ${data.token}`, "content-type": "application/json" },
      body: JSON.stringify({ url: url.trim() }),
      credentials: "omit",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    const body: unknown = await response.json().catch(() => null);
    if (response.ok) return { ok: true, preview: body as SourcePreview };
    return { ok: false, ...failure(body) };
  } catch {
    return { ok: false, error: "failed" };
  }
}

/** The largest file the app sends (FEED-3, SRC-17). */
export const MAX_FILE_BYTES = 5 * 1024 * 1024;

/** The files the file picker offers for a feed (HOST-1, HOST-7). */
export const FEED_FILE_TYPES = "application/json,.json";

/**
 * Sends a file the user chose to the source function, compressed with gzip,
 * as a new source, or with `feedId` as a new version of that source from a
 * file (HOST-2, HOST-7). A file over 5 MB isn't sent (SRC-17); the function
 * URL's 413 for a request it doesn't take counts the same.
 */
export async function previewFile(
  file: Blob,
  feedId?: string,
  send: typeof fetch = (input, init) => globalThis.fetch(input, init),
): Promise<PreviewResult> {
  if (file.size > MAX_FILE_BYTES) return { ok: false, error: "too-big" };
  try {
    const { data } = await backend().auth.token();
    if (!data?.token) return { ok: false, error: "failed" };
    const compressed = new Response(await file.arrayBuffer()).body?.pipeThrough(
      new CompressionStream("gzip"),
    );
    const body = await new Response(compressed).arrayBuffer();
    const query = feedId ? `?feed=${encodeURIComponent(feedId)}` : "";
    const response = await send(sourcesEndpoint(`/file${query}`), {
      method: "POST",
      headers: { authorization: `Bearer ${data.token}`, "content-type": "application/gzip" },
      body,
      credentials: "omit",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (response.status === 413) return { ok: false, error: "too-big" };
    const answer: unknown = await response.json().catch(() => null);
    if (response.ok) return { ok: true, preview: answer as SourcePreview };
    return { ok: false, ...failure(answer) };
  } catch {
    return { ok: false, error: "failed" };
  }
}

/** Subscribes the user to the version the preview showed (SRC-9, DATA-3). */
export async function subscribe(preview: SourcePreview): Promise<void> {
  const { error } = await backend()
    .from("subscriptions")
    .insert({ feed_id: preview.feedId, accepted_version_id: preview.versionId });
  if (error) throw new Error(error.message);
}

/**
 * Adds a new source from an agent (HOST-20): accepts the version its
 * preview showed, only while the subscription still waits. Resolves to
 * whether it was added; false when another device added it or it was
 * discarded meanwhile.
 */
export async function addWaitingSource(feedId: string, versionId: string): Promise<boolean> {
  const { data, error } = await backend()
    .from("subscriptions")
    .update({ accepted_version_id: versionId })
    .eq("feed_id", feedId)
    .is("accepted_version_id", null)
    .select("feed_id");
  if (error) throw new Error(error.message);
  return Array.isArray(data) && data.length > 0;
}

/** Puts off the Today line of the new sources waiting now, on this device only (HOST-19). */
export async function putOffNewSources(db: DeviceDb = deviceDb()): Promise<void> {
  await db.waitingSources.toCollection().modify({ putOff: true });
}

/** A homepage's host name, for a link that uses https only (FEED-7); null otherwise. */
export function homepageHost(homepage: string | null): string | null {
  if (!homepage) return null;
  try {
    const url = new URL(homepage);
    return url.protocol === "https:" ? url.hostname : null;
  } catch {
    return null;
  }
}

// Changing a subscription: its switch, its pause and removing it (SRC-20 to
// SRC-25, UPD-17). Each needs a connection, and reaches the user's other
// devices at their next read of the subscriptions (DEV-5).

/** How long a pause lasts (SRC-20). */
export type PauseLength = "week" | "month" | "indefinitely";

const DAY_MS = 24 * 60 * 60_000;

/** When a pause chosen at `now` ends: 7 or 30 days later, or never (SRC-20). */
export function pauseUntil(length: PauseLength, now: Date): Date {
  if (length === "indefinitely") return PAUSED_INDEFINITELY;
  return new Date(now.getTime() + (length === "week" ? 7 : 30) * DAY_MS);
}

/** A pause's end as PostgreSQL takes it: "infinity" until the user resumes. */
function pauseValue(until: Date | null): string | null {
  if (until === null) return null;
  return until.getTime() === PAUSED_INDEFINITELY.getTime() ? "infinity" : until.toISOString();
}

async function changeSubscription(feedId: string, values: Record<string, unknown>) {
  const { error } = await backend().from("subscriptions").update(values).eq("feed_id", feedId);
  if (error) throw new Error(error.message);
}

/** Switches **Update automatically** (UPD-17). */
export function setAutoUpdate(feedId: string, on: boolean): Promise<void> {
  return changeSubscription(feedId, { auto_update: on });
}

/** Pauses a source until `until`, or resumes it with null (SRC-20, SRC-22). */
export function setPause(feedId: string, until: Date | null): Promise<void> {
  return changeSubscription(feedId, { paused_until: pauseValue(until) });
}

/** Removes a source; its progress stays with the account (SRC-23). */
export async function removeSubscription(feedId: string): Promise<void> {
  const { error } = await backend().from("subscriptions").delete().eq("feed_id", feedId);
  if (error) throw new Error(error.message);
}

/** Removes a source from a file for good, with the user's progress on it (HOST-13). */
export async function removeHostedSource(feedId: string): Promise<void> {
  const { error } = await backend().rpc("remove_hosted_source", { p_feed: feedId });
  if (error) throw new Error(error.message);
}
