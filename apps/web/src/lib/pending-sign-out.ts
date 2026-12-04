// ACC-12: a sign-out that can't reach the backend is sent again later. The
// client drops its session at once, so the app keeps the token it needs.
// docs/architecture/accounts.md, "How sign-out works".

export const PENDING_SIGN_OUT_KEY = "notablia.pending-sign-out";
const SESSION_HEADER = "X-AmplifyGen3-Session";

type PendingSignOut = { url: string; session: string };

function urlOf(input: RequestInfo | URL): string {
  return input instanceof Request ? input.url : String(input);
}

/** True for the request that ends the session on the backend. */
export function isSignOutRequest(input: RequestInfo | URL, init?: RequestInit): boolean {
  return init?.method === "POST" && new URL(urlOf(input)).pathname.endsWith("/auth/sign-out");
}

/** Keeps the session token of a sign-out request that didn't reach the backend. */
export function rememberSignOut(input: RequestInfo | URL, init?: RequestInit): void {
  const session = new Headers(init?.headers).get(SESSION_HEADER);
  if (!session) return;
  const pending: PendingSignOut = { url: urlOf(input), session };
  localStorage.setItem(PENDING_SIGN_OUT_KEY, JSON.stringify(pending));
}

/**
 * Sends a kept sign-out to the backend. It is forgotten once the backend
 * accepts it, and kept for the next try when the backend can't be reached.
 */
export async function finishSignOut(
  apiKey: string,
  send: typeof fetch = (input, init) => globalThis.fetch(input, init),
): Promise<void> {
  const stored = localStorage.getItem(PENDING_SIGN_OUT_KEY);
  if (!stored) return;
  const { url, session } = JSON.parse(stored) as PendingSignOut;
  try {
    const response = await send(url, {
      method: "POST",
      credentials: "omit",
      headers: { "Content-Type": "application/json", apikey: apiKey, [SESSION_HEADER]: session },
      body: "{}",
    });
    if (response.ok) localStorage.removeItem(PENDING_SIGN_OUT_KEY);
  } catch {
    // Still offline: the next start or the next "online" event tries again.
  }
}
