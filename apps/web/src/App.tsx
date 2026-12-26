import { useCallback, useEffect, useMemo, useState } from "react";
import {
  checkSession,
  finishPendingSignOut,
  type SignInFailure,
  signInWithGoogle,
  signOut,
  type User,
} from "@/lib/auth";
import { cn } from "@/lib/cn";
import { claimDeviceFor, hasStoredSession, storedAccount } from "@/lib/device-data";
import { useInstall } from "@/lib/install";
import { checkBackend, type Unreachable } from "@/lib/reachability";
import { syncSettingsNow } from "@/lib/settings";
import { EVERY_MS, isLoaded, refreshSources, retrySources, syncEventsNow } from "@/lib/sync";
import { Checking } from "@/screens/checking";
import { Offline } from "@/screens/offline";
import { SignIn } from "@/screens/sign-in";
import { SignedInApp } from "@/signed-in-app";

type State =
  | { kind: "checking" }
  | { kind: "offline"; reason: Unreachable }
  | { kind: "signedOut"; failure: SignInFailure | null; busy: boolean }
  | { kind: "signedIn"; user: User };

type AppProps = {
  /** Why the sign-in this page came back from didn't finish, if it didn't. */
  initialFailure?: SignInFailure | null;
};

export default function App({ initialFailure = null }: AppProps) {
  const [state, setState] = useState<State>({ kind: "checking" });

  const signedOut = useMemo<State>(
    () => ({ kind: "signedOut", failure: initialFailure, busy: false }),
    [initialFailure],
  );

  // The account is confirmed: it owns the device's data, and its items download (ACC-8, DEV-5).
  const confirmed = useCallback(async (user: User) => {
    await claimDeviceFor(user);
    setState((current) => (current.kind === "signedIn" ? { kind: "signedIn", user } : current));
    // Sources are checked for updates and come down (UPD-1, DEV-5).
    void refreshSources();
    // Unsent changes go to the account, and the account's come back (SET-4, SET-5).
    void syncSettingsNow().catch(() => {
      // The next start or the next "online" event tries again.
    });
    // Learning events go up and come down: at start and back online (SYNC-8).
    void syncEventsNow();
  }, []);

  // Asks the backend about a session the app already started from (DEV-10):
  // only a session it no longer accepts changes the screen.
  const verify = useCallback(async () => {
    const reason = await checkBackend();
    if (reason) {
      // Tried all the same, so that Today can say since when it fails (SYNC-14).
      if (reason === "unreachable") {
        void refreshSources();
        void syncEventsNow();
      }
      return;
    }
    const session = await checkSession();
    if (session.kind === "signedOut") setState(signedOut);
    else if (session.kind === "signedIn") await confirmed(session.user);
  }, [confirmed, signedOut]);

  // Starts from the device's data when it can (DEV-9); otherwise checks the
  // backend, then the session, and shows the screen that fits (DEV-11).
  const open = useCallback(async () => {
    const account = storedAccount();
    if (account && hasStoredSession() && (await isLoaded())) {
      setState({ kind: "signedIn", user: account });
      void verify();
      return;
    }
    setState({ kind: "checking" });
    const reason = await checkBackend();
    if (reason) return setState({ kind: "offline", reason }); // APP-5
    const session = await checkSession();
    if (session.kind !== "signedIn") return setState(signedOut);
    // Rejects when the local database can't be opened (APP-10).
    await isLoaded();
    setState({ kind: "signedIn", user: session.user });
    await confirmed(session.user);
  }, [confirmed, signedOut, verify]);

  // The local database can't be opened (APP-10): the error boundary shows it.
  const [broken, setBroken] = useState<{ error: unknown } | null>(null);
  if (broken) throw broken.error;
  const start = useCallback(() => {
    open().catch((error: unknown) => setBroken({ error }));
  }, [open]);
  useEffect(start, [start]);

  // Back online with a session, the app checks it and downloads (DEV-5).
  const signedIn = state.kind === "signedIn";
  useEffect(() => {
    if (!signedIn) return;
    const recheck = () => void verify();
    window.addEventListener("online", recheck);
    return () => window.removeEventListener("online", recheck);
  }, [signedIn, verify]);

  // While signed in, events also sync when the app becomes visible again and
  // every few minutes (SYNC-8); becoming visible also checks the sources for
  // updates and reads them again (UPD-1, DEV-5).
  useEffect(() => {
    if (!signedIn) return;
    const visible = () => {
      if (document.visibilityState !== "visible") return;
      void syncEventsNow();
      void refreshSources();
    };
    document.addEventListener("visibilitychange", visible);
    const every = setInterval(() => {
      void syncEventsNow();
      void retrySources();
    }, EVERY_MS);
    return () => {
      document.removeEventListener("visibilitychange", visible);
      clearInterval(every);
    };
  }, [signedIn]);

  // Back online, the offline page checks again by itself (APP-6).
  const offline = state.kind === "offline";
  useEffect(() => {
    if (!offline) return;
    window.addEventListener("online", start);
    return () => window.removeEventListener("online", start);
  }, [offline, start]);

  // A sign-out that couldn't reach the backend goes out again at start and once back online (ACC-12).
  useEffect(() => {
    const finish = () => void finishPendingSignOut();
    finish();
    window.addEventListener("online", finish);
    return () => window.removeEventListener("online", finish);
  }, []);

  const install = useInstall();

  async function continueWithGoogle() {
    setState({ kind: "signedOut", failure: null, busy: true });
    const failure = await signInWithGoogle();
    if (failure) setState({ kind: "signedOut", failure, busy: false });
  }

  return (
    <main
      className={cn(
        "grid min-h-dvh px-4",
        // The account card sits in the middle. A signed-in page fills the
        // height, so a session's card can grow; screens start at the top.
        state.kind === "signedIn" ? "pb-8" : "content-center py-12",
      )}
    >
      {state.kind === "checking" && <Checking />}
      {state.kind === "offline" && <Offline reason={state.reason} onTryAgain={start} />}
      {state.kind === "signedOut" && (
        <SignIn
          failure={state.failure}
          busy={state.busy}
          onContinue={continueWithGoogle}
          onInstall={install}
        />
      )}
      {state.kind === "signedIn" && (
        <SignedInApp
          user={state.user}
          onInstall={install}
          onSignOut={() => {
            void signOut().then(() => setState({ kind: "signedOut", failure: null, busy: false }));
          }}
        />
      )}
    </main>
  );
}
