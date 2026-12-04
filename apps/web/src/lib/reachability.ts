/** Why the app can't start: no connection, or a connection but no backend (APP-5). */
export type Unreachable = "offline" | "unreachable";

const TIMEOUT_MS = 10_000;

/**
 * Asks the backend's health check whether it can be reached. Resolves to null
 * when it answers, and otherwise to the reason for the offline page.
 */
export async function checkBackend(
  send: typeof fetch = (input, init) => globalThis.fetch(input, init),
): Promise<Unreachable | null> {
  if (!navigator.onLine) return "offline";
  try {
    const response = await send(`${import.meta.env.AMPLIFY_BACKEND_URL}/health`, {
      headers: { apikey: import.meta.env.AMPLIFY_BACKEND_PUBLISHABLE_KEY },
      credentials: "omit",
      cache: "no-store",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    return response.ok ? null : "unreachable";
  } catch {
    // The connection can drop during the request.
    return navigator.onLine ? "unreachable" : "offline";
  }
}
