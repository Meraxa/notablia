import type { NextReview } from "@notablia/scheduler";

/** "1 item", "12 items". */
const items = (count: number) => (count === 1 ? "1 item" : `${count} items`);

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
  nav: {
    back: "Back",
    account: "Account",
    opensInNewTab: "(opens in a new tab)",
  },
  offline: {
    offline: "You're offline. notablia needs a connection to set up this device.",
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
  start: {
    empty: "Nothing to learn yet",
    emptyBody: "Add a source to get something to learn. The sample feed shows how notablia works.",
    addSample: "Add the sample feed",
    addByUrl: "Add a source by URL",
    toLearn: "To learn",
    toReview: "to review",
    new: "new",
    learn: "Learn",
    nothingNow: "Nothing to learn right now.",
    nextReview: (next: NextReview) => {
      if (next.when === "tomorrow") return "Next review tomorrow.";
      if (next.when === "later") return `Next review in ${next.days} days.`;
      return `Next review in ${next.in.amount} ${next.in.unit}.`;
    },
    yourSources: "Your sources",
    items,
    addSource: "Add a source",
  },
  addSource: {
    title: "Add a source",
    feedAddress: "Feed address",
    hint: "The address of a learn.json file, starting with https://",
    placeholder: "https://example.com/learn.json",
    check: "Check",
    checking: "Checking…",
    offline: "You're offline. Adding a source needs a connection.",
    // SRC-12 to SRC-19; a detail sentence follows SRC-13 and SRC-15.
    errors: {
      "invalid-url": "Enter an address that starts with https://.",
      "not-reachable": "notablia couldn't load this address.",
      "not-a-feed": "This address doesn't serve a notablia feed.",
      invalid: "This feed has errors, so notablia can't add it.",
      "newer-format": "This feed uses a newer format than notablia understands yet.",
      "too-big": "This feed is too big. notablia takes feeds up to 5 MB and 10,000 items.",
      "rate-limited": "You've checked many feeds in a short time. Please wait a few minutes.",
      failed: "notablia can't be reached right now. Please try again.",
    },
  },
  preview: {
    loading: "Loading the feed…",
    by: (author: string) => `by ${author}`,
    items: (count: number) => `${items(count)}.`,
    skipped: (count: number) => `${count} of them can't be learned yet.`,
    alreadyHave: "You already have this source.",
    add: "Add",
    adding: "Adding…",
    back: "Back",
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
