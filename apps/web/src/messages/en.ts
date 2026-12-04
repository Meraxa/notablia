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
    email: "Email",
    password: "Password",
    submit: "Sign in",
    submitting: "Signing in…",
    wrongCredentials: "Email or password is wrong.",
    failed: "Signing in didn't work. Please try again.",
  },
  home: {
    greeting: (name: string) => `Hello, ${name}.`,
    placeholder: "Your learning sessions will appear here.",
    signOut: "Sign out",
  },
  dialog: {
    cancel: "Cancel",
  },
} as const;

export const messages = en;
