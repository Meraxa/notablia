import { backend, SIGN_IN_FAILED_PARAM } from "./backend";

export interface User {
  name: string;
  email: string;
}

/** Returns the signed-in user, or `null` when signed out or the session isn't accepted (ACC-8). */
export async function currentUser(): Promise<User | null> {
  const { data } = await backend().auth.getSession();
  const user = data?.session?.user;
  return user ? { name: user.name ?? "", email: user.email ?? "" } : null;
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

export async function signOut(): Promise<void> {
  await backend().auth.signOut();
}
