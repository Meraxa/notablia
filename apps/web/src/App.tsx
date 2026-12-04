import { type FormEvent, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Wordmark } from "@/components/wordmark";
import { currentUser, type SignInError, signIn, signOut, type User } from "@/lib/auth";
import { messages } from "@/messages/en";

type State = { kind: "checking" } | { kind: "signedOut" } | { kind: "signedIn"; user: User };

export default function App() {
  const [state, setState] = useState<State>({ kind: "checking" });

  useEffect(() => {
    currentUser()
      .then((user) => setState(user ? { kind: "signedIn", user } : { kind: "signedOut" }))
      .catch(() => setState({ kind: "signedOut" }));
  }, []);

  return (
    <main className="mx-auto grid max-w-md gap-8 px-5 py-12">
      <Wordmark />
      {state.kind === "checking" && <p>{messages.app.checkingSession}</p>}
      {state.kind === "signedOut" && (
        <SignIn onSignedIn={(user) => setState({ kind: "signedIn", user })} />
      )}
      {state.kind === "signedIn" && (
        <Home
          user={state.user}
          onSignedOut={() => {
            void signOut().then(() => setState({ kind: "signedOut" }));
          }}
        />
      )}
    </main>
  );
}

function SignIn({ onSignedIn }: { onSignedIn: (user: User) => void }) {
  const [error, setError] = useState<SignInError | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setBusy(true);
    const failure = await signIn(String(form.get("email")), String(form.get("password")));
    setBusy(false);
    if (failure) return setError(failure);
    const user = await currentUser();
    if (user) onSignedIn(user);
  }

  return (
    <form className="grid gap-4" onSubmit={submit}>
      <div className="grid gap-1">
        <Label htmlFor="email">{messages.signIn.email}</Label>
        <Input id="email" name="email" type="email" autoComplete="email" required />
      </div>
      <div className="grid gap-1">
        <Label htmlFor="password">{messages.signIn.password}</Label>
        <Input
          id="password"
          name="password"
          type="password"
          autoComplete="current-password"
          required
        />
      </div>
      {error && <p role="alert">{messages.signIn[error]}</p>}
      <Button type="submit" variant="primary" disabled={busy}>
        {busy ? messages.signIn.submitting : messages.signIn.submit}
      </Button>
    </form>
  );
}

function Home({ user, onSignedOut }: { user: User; onSignedOut: () => void }) {
  return (
    <section className="grid gap-4">
      <p>{messages.home.greeting(user.name || user.email)}</p>
      <p>{messages.home.placeholder}</p>
      <Button onClick={onSignedOut}>{messages.home.signOut}</Button>
    </section>
  );
}
