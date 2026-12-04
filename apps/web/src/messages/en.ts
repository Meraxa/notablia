/**
 * Every text the app shows (DS-9). Components read them from here and never
 * contain text of their own, so another language can be added in one place.
 */
export const en = {
  app: {
    name: "notablia",
    checkingSession: "Checking sign-in…",
  },
  account: {
    tagline: "Your notes, back at the right time and in the right form.",
    inviteOnly: "notablia is invite-only for now.",
    install: "Install",
  },
  offline: {
    offline: "You're offline. notablia needs a connection for now.",
    unreachable: "notablia can't be reached right now.",
    tryAgain: "Try again",
  },
  signIn: {
    continueWithGoogle: "Continue with Google",
    opening: "Opening Google…",
    cancelled: "Sign-in was cancelled.",
    failed: "Signing in didn't work. Please try again.",
  },
  signedIn: {
    signedInAs: "Signed in as",
    signOut: "Sign out",
  },
  signOutWarning: {
    title: "Sign out?",
    body: (unsaved: number) =>
      unsaved === 1
        ? "1 review hasn't been saved to your account yet. If you sign out now, it is lost."
        : `${unsaved} reviews haven't been saved to your account yet. If you sign out now, they are lost.`,
    confirm: "Sign out anyway",
  },
  dialog: {
    cancel: "Cancel",
  },
} as const;

export const messages = en;
