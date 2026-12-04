/**
 * Every text the app shows (DS-9). Components read them from here and never
 * contain text of their own, so another language can be added in one place.
 */
export const en = {
  app: {
    name: "notablia",
    checkingSession: "Checking sign-in…",
  },
  signIn: {
    tagline: "Your notes, back at the right time and in the right form.",
    continueWithGoogle: "Continue with Google",
    opening: "Opening Google…",
    inviteOnly: "notablia is invite-only for now.",
    cancelled: "Sign-in was cancelled.",
    failed: "Signing in didn't work. Please try again.",
  },
  signedIn: {
    signedInAs: "Signed in as",
    signOut: "Sign out",
  },
  dialog: {
    cancel: "Cancel",
  },
} as const;

export const messages = en;
