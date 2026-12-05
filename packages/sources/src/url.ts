// Feed URLs: what may be fetched (SRC-2) and how URLs are compared (SRC-7).
// docs/architecture/sources.md

export const MAX_URL_LENGTH = 2000;

/** Which addresses a fetch may use. Only the local server relaxes it, for tests. */
export interface FetchPolicy {
  /** Allows `http` addresses on the device itself (`SOURCES_ALLOW_LOCAL_FEEDS`). */
  allowLocalFeeds: boolean;
}

export const STRICT: FetchPolicy = { allowLocalFeeds: false };

const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);

/** Whether a URL names the device itself. */
export function isLocalHost(url: URL): boolean {
  return LOCAL_HOSTS.has(url.hostname);
}

/**
 * The feed URL the user entered, if it may be fetched: `https`, no user name
 * or password, at most 2,000 characters (SRC-2). Otherwise undefined.
 */
export function parseFeedUrl(input: unknown, policy: FetchPolicy = STRICT): URL | undefined {
  if (typeof input !== "string") return;
  const text = input.trim();
  if (text.length === 0 || text.length > MAX_URL_LENGTH) return;
  let url: URL;
  try {
    url = new URL(text);
  } catch {
    return;
  }
  if (url.username || url.password) return;
  if (url.protocol === "https:") return url;
  if (url.protocol === "http:" && policy.allowLocalFeeds && isLocalHost(url)) return url;
  return;
}

/**
 * The form in which URLs are compared and stored (SRC-7): lowercase scheme
 * and host (the URL parser does both), no default port, no fragment.
 */
export function normalizeFeedUrl(url: URL): string {
  const normal = new URL(url.href);
  normal.hash = "";
  return normal.href;
}
