import { useEffect, useState } from "react";
import {
  currentUser,
  finishPendingSignOut,
  type SignInFailure,
  signInWithGoogle,
  signOut,
  type User,
} from "@/lib/auth";
import { claimDeviceFor, unsavedReviewCount } from "@/lib/device-data";
import { useInstall } from "@/lib/install";
import { Checking } from "@/screens/checking";
import { SignIn } from "@/screens/sign-in";
import { SignedIn } from "@/screens/signed-in";

type State =
  | { kind: "checking" }
  | { kind: "signedOut"; failure: SignInFailure | null; busy: boolean }
  | { kind: "signedIn"; user: User };

type AppProps = {
  /** Why the sign-in this page came back from didn't finish, if it didn't. */
  initialFailure?: SignInFailure | null;
};

export default function App({ initialFailure = null }: AppProps) {
  const [state, setState] = useState<State>({ kind: "checking" });

  useEffect(() => {
    const signedOut: State = { kind: "signedOut", failure: initialFailure, busy: false };
    currentUser()
      .then(async (user) => {
        if (!user) return setState(signedOut);
        await claimDeviceFor(user.id); // ACC-8
        setState({ kind: "signedIn", user });
      })
      .catch(() => setState(signedOut));
  }, [initialFailure]);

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
    <main className="grid min-h-dvh content-center px-4 py-12">
      {state.kind === "checking" && <Checking />}
      {state.kind === "signedOut" && (
        <SignIn
          failure={state.failure}
          busy={state.busy}
          onContinue={continueWithGoogle}
          onInstall={install}
        />
      )}
      {state.kind === "signedIn" && (
        <SignedIn
          email={state.user.email}
          unsavedReviews={unsavedReviewCount()}
          onInstall={install}
          onSignOut={() => {
            void signOut().then(() => setState({ kind: "signedOut", failure: null, busy: false }));
          }}
        />
      )}
    </main>
  );
}
