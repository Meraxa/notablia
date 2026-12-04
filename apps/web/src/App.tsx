import { useEffect, useState } from "react";
import { Text } from "@/components/text";
import { currentUser, type SignInFailure, signInWithGoogle, signOut, type User } from "@/lib/auth";
import { messages } from "@/messages/en";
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
      .then((user) => setState(user ? { kind: "signedIn", user } : signedOut))
      .catch(() => setState(signedOut));
  }, [initialFailure]);

  async function continueWithGoogle() {
    setState({ kind: "signedOut", failure: null, busy: true });
    const failure = await signInWithGoogle();
    if (failure) setState({ kind: "signedOut", failure, busy: false });
  }

  return (
    <main className="grid min-h-dvh content-center px-4 py-12">
      {state.kind === "checking" && <Text tone="muted">{messages.app.checkingSession}</Text>}
      {state.kind === "signedOut" && (
        <SignIn failure={state.failure} busy={state.busy} onContinue={continueWithGoogle} />
      )}
      {state.kind === "signedIn" && (
        <SignedIn
          email={state.user.email}
          onSignOut={() => {
            void signOut().then(() => setState({ kind: "signedOut", failure: null, busy: false }));
          }}
        />
      )}
    </main>
  );
}
