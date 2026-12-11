import { backend } from "./backend";

// Adding a source: the preview from the source function and the subscription
// through the Data API (docs/architecture/sources.md, "How adding a source works").

/** The sample feed, added with one button on the empty start screen (SRC-10). */
export const SAMPLE_FEED_URL = "https://docs.notablia.dev/sample/learn.json";

const TIMEOUT_MS = 30_000;

/** What the source function found at an address (SRC-6, SRC-8). */
export interface SourcePreview {
  feedId: string;
  versionId: string;
  url: string;
  title: string;
  author: string | null;
  homepage: string | null;
  /** Items that can be learned. */
  itemCount: number;
  /** The items that can be learned, by policy (SRC-6). */
  policyCounts: Readonly<Record<string, number>>;
  /** Items left out of learning (FEED-5). */
  skippedCount: number;
  alreadySubscribed: boolean;
}

/** Why a preview failed: the source function's error codes (SRC-12 to SRC-18), and `failed` for SRC-19. */
export type PreviewFailure =
  | { error: "invalid-url" | "not-a-feed" | "newer-format" | "too-big" | "rate-limited" | "failed" }
  | { error: "not-reachable" | "invalid"; detail: string };

export type PreviewResult = { ok: true; preview: SourcePreview } | ({ ok: false } & PreviewFailure);

const KNOWN = new Set(["invalid-url", "not-a-feed", "newer-format", "too-big", "rate-limited"]);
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

/** Subscribes the user to the version the preview showed (SRC-9, DATA-3). */
export async function subscribe(preview: SourcePreview): Promise<void> {
  const { error } = await backend()
    .from("subscriptions")
    .insert({ feed_id: preview.feedId, accepted_version_id: preview.versionId });
  if (error) throw new Error(error.message);
}
