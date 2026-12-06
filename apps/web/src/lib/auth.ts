import { backend, SIGN_IN_FAILED_PARAM } from "./backend";
import { clearAccountData } from "./device-data";
import { finishSignOut } from "./pending-sign-out";

export interface User {
  id: string;
  name: string;
  email: string;
}

/**
 * What the backend says about the session: the user, signed out when it no
 * longer accepts the session (ACC-8), or unknown when it couldn't be asked,
 * which changes nothing (DEV-10).
 */
export type SessionCheck =
  | { kind: "signedIn"; user: User }
  | { kind: "signedOut" }
  | { kind: "unknown" };

export async function checkSession(): Promise<SessionCheck> {
  try {
    const { data, error } = await backend().auth.getSession();
    const user = data?.session?.user;
    if (user) {
      return {
        kind: "signedIn",
        user: { id: user.id, name: user.name ?? "", email: user.email ?? "" },
      };
    }
    // No status: the request didn't get an answer. 5xx: the backend failed.
    if (error && (!error.status || error.status >= 500)) return { kind: "unknown" };
    return { kind: "signedOut" };
  } catch {
    return { kind: "unknown" };
  }
}

/** Why the last sign-in at Google didn't finish: cancelled (ACC-4) or failed (ACC-5). */
export type SignInFailure = "cancelled" | "failed";

/**
 * Reads the outcome of a sign-in that came back without a session. The backend
 * sends a cancel or an error at Google to `/?sign-in-failed&error=<reason>`;
 * Google reports a cancel as `access_denied`.
 */
export function signInFailure(url: URL): SignInFailure | null {
  if (!url.searchParams.has(SIGN_IN_FAILED_PARAM)) return null;
  return url.searchParams.get("error") === "access_denied" ? "cancelled" : "failed";
}

/** The same address without the sign-in failure markers, so a reload doesn't show the note again. */
export function withoutSignInFailure(url: URL): URL {
  const clean = new URL(url);
  clean.searchParams.delete(SIGN_IN_FAILED_PARAM);
  clean.searchParams.delete("error");
  clean.searchParams.delete("error_description");
  return clean;
}

/**
 * Starts the sign-in with Google: the backend answers with Google's address,
 * and the browser goes there. Resolves to "failed" when it can't start.
 */
export async function signInWithGoogle(): Promise<SignInFailure | null> {
  const { data, error } = await backend().auth.signIn.social({
    provider: "google",
    callbackURL: `${window.location.origin}/`,
  });
  if (error || !data.url) return "failed";
  window.location.assign(data.url);
  return null;
}

/**
 * Signs this device out (ACC-9): ends its session on the backend, or later if
 * the backend can't be reached (ACC-12), and deletes the account's data from
 * the device (ACC-10).
 */
export async function signOut(): Promise<void> {
  await backend().auth.signOut();
  await clearAccountData();
}

/** Sends a sign-out that couldn't reach the backend before (ACC-12). */
export function finishPendingSignOut(): Promise<void> {
  return finishSignOut(import.meta.env.AMPLIFY_BACKEND_PUBLISHABLE_KEY);
}
