import { type FormEvent, useEffect, useState } from "react";
import { currentUser, signIn, signOut, type User } from "./lib/auth";

type State = { kind: "checking" } | { kind: "signedOut" } | { kind: "signedIn"; user: User };

export default function App() {
  const [state, setState] = useState<State>({ kind: "checking" });

  useEffect(() => {
    currentUser()
      .then((user) => setState(user ? { kind: "signedIn", user } : { kind: "signedOut" }))
      .catch(() => setState({ kind: "signedOut" }));
  }, []);

  return (
    <main className="shell">
      <h1 className="brand">notablia</h1>
      {state.kind === "checking" && <p className="muted">Checking sign-in…</p>}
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
  const [error, setError] = useState<string | null>(null);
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
    <form className="card" onSubmit={submit}>
      <label>
        Email
        <input name="email" type="email" autoComplete="email" required />
      </label>
      <label>
        Password
        <input name="password" type="password" autoComplete="current-password" required />
      </label>
      {error && <p role="alert">{error}</p>}
      <button type="submit" disabled={busy}>
        {busy ? "Signing in…" : "Sign in"}
      </button>
    </form>
  );
}

function Home({ user, onSignedOut }: { user: User; onSignedOut: () => void }) {
  return (
    <section className="card">
      <p>Hello, {user.name || user.email}.</p>
      <p className="muted">Your learning sessions will appear here.</p>
      <button type="button" onClick={onSignedOut}>
        Sign out
      </button>
    </section>
  );
}
