import type { Interval, NextReview } from "@notablia/scheduler";

/** "12", "6,096". */
const number = new Intl.NumberFormat("en").format;

/** "1 card", "12 cards". */
const cards = (count: number) => (count === 1 ? "1 card" : `${number(count)} cards`);

/** "1 review", "12 reviews": ratings and feedback on quotes (SYNC-11). */
const reviews = (count: number) => (count === 1 ? "1 review" : `${number(count)} reviews`);

/** "1 item", "12 items". */
const items = (count: number) => (count === 1 ? "1 item" : `${number(count)} items`);

/** "1 item loses its schedule", "18 items lose their schedule" (SCH-33, SRC-48). */
const losesSchedule = (count: number) =>
  `${items(count)} ${count === 1 ? "loses its" : "lose their"} schedule`;

/** "10 min", "3 h", "4 d", "2 mo", "1.5 y" (SCH-2). */
const interval = ({ amount, unit }: Interval) => `${amount} ${unit}`;

const unitWords = { min: "minute", h: "hour", d: "day", mo: "month", y: "year" } as const;

/** "1 minute", "4 days", "1.5 years" (VOC-11). */
const intervalWords = ({ amount, unit }: Interval) =>
  `${amount} ${unitWords[unit]}${amount === 1 ? "" : "s"}`;

const languageNames = new Intl.DisplayNames(["en"], { type: "language" });

/** "English" for `en`. A feed's language tag can be well formed for the feed check and still unknown to `Intl`. */
const languageName = (tag: string) => {
  try {
    return languageNames.of(tag) ?? tag;
  } catch {
    return tag;
  }
};

/** "English to German": what a word's direction shows, and what it asks for (VOC-8). */
const direction = (
  shown: "understand" | "produce",
  word: { language: string; translationLanguage: string },
) => {
  const names = [languageName(word.language), languageName(word.translationLanguage)];
  return (shown === "understand" ? names : names.reverse()).join(" to ");
};

/** "Next review in 10 min", "Next review tomorrow", "Next review in 3 days" (SCH-13, SEARCH-13). */
const nextReviewLine = (next: NextReview) => {
  if (next.when === "tomorrow") return "Next review tomorrow";
  if (next.when === "later") return `Next review in ${next.days} days`;
  return `Next review in ${interval(next.in)}`;
};

/** The same as a sentence (SCH-8, SCH-13). */
const nextReview = (next: NextReview) => `${nextReviewLine(next)}.`;

/** "3 of 12 lessons", "Course finished" (CRS-18). */
const lessonsDone = (finished: number, total: number) =>
  finished === total ? "Course finished" : `${finished} of ${total} lessons`;

const dayMonth = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long" });

/** "19 December": a date in the source panel (SRC-20, UPD-13, UPD-23). */
const day = (date: Date) => dayMonth.format(date);

/** "24 December" for a learning day, YYYY-MM-DD (STAT-13). */
const learningDay = (isoDay: string) => day(new Date(`${isoDay}T12:00`));

const dayMonthYear = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "long",
  year: "numeric",
});

/** The day a date falls on, at midnight on the device. */
const startOfDay = (date: Date) => new Date(date.getFullYear(), date.getMonth(), date.getDate());

/**
 * "19 December", with the year for a day a year or more before or after
 * today, such as "19 December 2027" (MCP-1).
 */
const dayNear = (date: Date, now: Date) => {
  const today = startOfDay(now);
  const yearBefore = new Date(today.getFullYear() - 1, today.getMonth(), today.getDate());
  const yearAfter = new Date(today.getFullYear() + 1, today.getMonth(), today.getDate());
  const then = startOfDay(date);
  return then <= yearBefore || then >= yearAfter ? dayMonthYear.format(date) : day(date);
};

/** When a token was last used, as its line in Access tokens says it (MCP-1). */
const lastUsed = (at: Date | null, now: Date) => {
  if (at === null) return "Never used";
  if (startOfDay(at).getTime() === startOfDay(now).getTime()) return "Last used today";
  return `Last used ${dayNear(at, now)}`;
};

/** "3 new, 2 changed, 1 removed", leaving out the parts that are zero (UPD-13, UPD-21). */
const changeCounts = ({
  added,
  changed,
  removed,
}: {
  added: number;
  changed: number;
  removed: number;
}) =>
  [
    [added, "new"],
    [changed, "changed"],
    [removed, "removed"],
  ]
    .filter(([count]) => (count as number) > 0)
    .map(([count, words]) => `${number(count as number)} ${words}`)
    .join(", ");

/** What a policy does with an item, as the changes view says it (UPD-8). */
const upperFirst = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

const policyWords: Readonly<Record<string, string>> = {
  memorize: "To memorize",
  resurface: "To resurface",
  reference: "For reference",
};

/**
 * Short labels for the policies in search results and the policy filter
 * (SEARCH-4, SEARCH-11).
 */
const itemWords = {
  study: "Lesson",
  memorize: "Card",
  resurface: "Quote",
  reference: "Reference",
} as const;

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
    close: "Close",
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
    signOut: "Sign out",
    // ACC-11: signing out saves what hasn't reached the account first.
    saving: "Saving your progress…",
  },
  // SYNC-11: where this device's progress stands, in the account menu.
  sync: {
    saved: "All your progress is saved to your account.",
    saving: (count: number) => `Saving ${reviews(count)} to your account…`,
    offline: (count: number) =>
      `You're offline. ${reviews(count)} will be saved to your account when you're back online.`,
    failed: (count: number) =>
      `${reviews(count)} couldn't be saved to your account yet. notablia tries again in a few minutes.`,
    /** SYNC-13 */
    setAside: (count: number) =>
      `${reviews(count)} can't be saved to your account. ${count === 1 ? "It counts" : "They count"} only on this device.`,
  },
  // SYNC-9, SYNC-10: the first start on a device.
  firstLoad: {
    loading: "Loading your sources and progress from your account…",
    once: "This happens once on each device. Afterwards, notablia works offline.",
    failed: "Couldn't load your sources and progress",
    checkConnection: "Check your connection and try again.",
    tryAgain: "Try again",
  },
  // APP-10: an error broke a screen, or the local database can't be opened.
  broken: {
    title: "notablia ran into a problem",
    body: "What you've learned is still on this device.",
    reload: "Reload",
  },
  today: {
    /** SYNC-14: above the counts, once it has failed for more than a day. */
    savingFails: (since: Date, count: number) =>
      `Your progress hasn't been saved to your account since ${day(since)}. ${
        count === 1 ? "1 review is" : `${number(count)} reviews are`
      } only on this device. notablia keeps trying while it's open.`,
    sourcesFail: (since: Date) =>
      `Your sources haven't been updated since ${day(since)}. notablia keeps trying while it's open.`,
    /** CRS-15 */
    newUsedUp: "Today's new items are used up. Another lesson adds more to your reviews.",
    nextReview,
    allPaused: "All your sources are paused.",
    /** "An update for How notablia works", "Updates for 2 sources" (UPD-19). */
    updates: (titles: readonly string[]) =>
      titles.length === 1 ? `An update for ${titles[0]}` : `Updates for ${titles.length} sources`,
    /** "Your agent wrote a new source: Hokusai.", "Your agent wrote 2 new sources." (HOST-19) */
    newSources: (titles: readonly string[]) =>
      titles.length === 1
        ? `Your agent wrote a new source: ${titles[0]}.`
        : `Your agent wrote ${titles.length} new sources.`,
    review: "Review",
    later: "Later",
  },
  // docs/architecture/home.md
  home: {
    onThisPage: "On this page",
    sections: { today: "Today", library: "Library", progress: "Progress" },
    add: "Add",
    /** "Sunday, 27 December" */
    date: (date: Date) =>
      date.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" }),
    // HOME-8
    yourCards: "Your cards",
    cards: (count: number) => `${cards(count)} for today`,
    /** "12 to review, 10 new and 3 quotes", without the parts that are zero. */
    whatTheyAre: (due: number, newToday: number, quotes: number) => {
      const parts = [
        ...(due > 0 ? [`${number(due)} to review`] : []),
        ...(newToday > 0 ? [`${number(newToday)} new`] : []),
        ...(quotes > 0 ? [quotes === 1 ? "1 quote" : `${number(quotes)} quotes`] : []),
      ];
      return new Intl.ListFormat("en-GB").format(parts);
    },
    startLearning: "Start learning",
    showSources: (count: number) => `Show all ${number(count)} sources`,
    hideSources: "Show fewer sources",
    // HOME-9
    done: "Done for today",
    nothingNow: "Nothing to learn right now",
    /** "Next lesson · 3 of 12" (CRS-14) */
    nextLesson: (lesson: number, lessons: number) => `Next lesson · ${lesson} of ${lessons}`,
    // HOME-11, HOME-12
    lessons: "Lessons",
    course: "Course",
    earlier: "Earlier lessons",
    later: "Later lessons",
    // HOME-17
    firstDay: "What do you want to learn?",
    firstDayBody: "Start with a short course, or bring your own.",
    bringYourOwn: "Or bring your own",
    agent: "Ask your agent",
    agentBody: "Claude or another agent writes a course on any topic, straight into notablia.",
    agentAction: "Connect an agent",
    fileOrAddress: "Add a file or an address",
    fileOrAddressBody:
      "A learn.json file that an agent wrote for you, or the address of a website that publishes one.",
    fileOrAddressAction: "Choose",
  },
  // HOME-13 to HOME-15
  library: {
    sort: "Sort",
    all: "All",
    sorts: { course: "Course", vocabulary: "Vocabulary", notes: "Notes", quotes: "Quotes" },
    filters: { course: "Courses", vocabulary: "Vocabulary", notes: "Notes", quotes: "Quotes" },
    /** "3 of 12 lessons · 412 of 1,240 known, 96 learning", or the number of items without any to memorize. */
    detail: (
      lessons: { finished: number; total: number } | null,
      states: { known: number; learning: number; all: number } | null,
      itemCount: number,
    ) =>
      [
        ...(lessons ? [lessonsDone(lessons.finished, lessons.total)] : []),
        states
          ? [
              `${number(states.known)} of ${number(states.all)} known`,
              ...(states.learning > 0 ? [`${number(states.learning)} learning`] : []),
            ].join(", ")
          : items(itemCount),
      ].join(" · "),
    today: (count: number) => `${number(count)} today`,
    update: "Update",
    paused: "Paused",
    add: "Add something to learn",
    addHint: "A ready-made course, a file, an address or your agent",
  },
  // HOME-20: the names of keys.
  keys: { enter: "Enter", space: "Space", ctrlEnter: "Ctrl+Enter", cmdEnter: "Cmd+Enter" },
  // HOME-3
  accountMenu: {
    name: "Account and settings",
    agents: "Agents and repositories",
    help: "Help",
  },
  sources: {
    items,
    removed: (title: string) => `${title} was removed.`,
    /** HOST-18 */
    newFromAgent: "New from your agent",
    /** HOST-21 */
    discarded: (title: string) => `${title} was discarded.`,
  },
  // The Updates panel (UPD-21).
  updates: {
    title: "Updates",
    /** "3 new, 2 changed, 1 removed" */
    counts: changeCounts,
    big: (count: number) =>
      count === 1 ? "1 big change starts over." : `${count} big changes start over.`,
    showChanges: "Show changes",
    update: "Update",
    updateAll: "Update all",
    updating: "Updating…",
    upToDate: (title: string) => `${title} is up to date.`,
    allUpToDate: "Everything is up to date.",
    backToHome: "Back to the home page",
    offline: "You're offline. Updating needs a connection.",
    failed: "notablia can't be reached right now. Please try again.",
  },
  // The changes view (UPD-22).
  changes: {
    title: (title: string) => `Changes in ${title}`,
    loading: "Loading the changes…",
    offline: "You're offline. Showing changes needs a connection.",
    added: (count: number) => `New (${number(count)})`,
    changed: (count: number) => `Changed (${number(count)})`,
    removed: (count: number) => `Removed (${number(count)})`,
    removedNote: "Your progress on these items is kept. If one comes back, so does its progress.",
    before: "Before",
    now: "Now",
    bigChange: "Big change",
    startOver: "Start over",
    /** The switch's name for screen readers: "Start over: Retrievability". */
    startOverFor: (headline: string) => `Start over: ${headline}`,
    /** A changed sound, which has no words of its own (UPD-8). */
    sound: { before: "The recording until now", after: "A new recording" },
    clip: { before: "The clip until now", after: "A new clip" },
    /** A changed picture: the device has only those of accepted versions (UPD-8, MEDIA-10). */
    image: { before: "The picture until now", after: "A new picture" },
    /** Whether a list's order matters (UPD-8). */
    ordered: { yes: "In an order", no: "In no order" },
    /** A diagram in words (UPD-8). */
    diagram: {
      types: { flow: "Flow", sequence: "Exchange" } as Readonly<Record<string, string>>,
      arrow: (from: string, to: string, text: string | null) =>
        `${from} → ${to}${text === null ? "" : `: ${text}`}`,
      asksFor: (labels: readonly string[]) => labels.join(", "),
      asksForAll: { flow: "All boxes", sequence: "All texts" } as Readonly<Record<string, string>>,
    },
    /** A picture in a lesson's text, by its description, and one that has another file now. */
    stepImage: (alt: string) => `Picture: ${alt}`,
    newStepImage: (alt: string) => `New picture: ${alt}`,
    policy: "Policy",
    /** "To memorize → For reference" (UPD-8) */
    policyChange: (before: string, after: string) =>
      `${policyWords[before] ?? before} → ${policyWords[after] ?? after}`,
    fields: {
      term: "Term",
      body: "Explanation",
      text: "Quote",
      work: "Book or podcast",
      note: "Note",
      title: "Title",
      unit: "Unit",
      steps: "Text",
      word: "Word",
      translation: "Translation",
      language: "Language",
      translationLanguage: "Language of the translation",
      accept: "Also right",
      example: "Example",
      exampleTranslation: "Translation of the example",
      sound: "Sound",
      image: "Picture",
      task: "What it does",
      command: "Command",
      ordered: "Order",
      entries: "Entries",
      sides: "Sides",
      statements: "Statements",
      type: "Type",
      boxes: "Boxes",
      arrows: "Arrows",
      hide: "Asks for",
      phrase: "Key phrase",
      clip: "Clip",
    } as Readonly<Record<string, string>>,
  },
  // Browsing one source (SRC-28 to SRC-39).
  sourceItems: {
    title: "Items",
    filter: "Filter",
    state: "Learning state",
    states: {
      all: "All",
      notStarted: "Not started",
      learning: "Learning",
      known: "Known",
      neverAsked: "Never asked again",
    },
    count: number,
    /** A choice's name for screen readers: "Not started (12)". */
    stateCount: (label: string, count: number) => `${label} (${number(count)})`,
    /** The count under **Known**, when some of them are marked (SRC-32). */
    known: (count: number, marked: number) =>
      count === 1
        ? "1 item, never asked again"
        : `${items(count)}, ${marked === count ? "all" : number(marked)} of them never asked again`,
    /** After "Select items" on the button that opens it (SRC-43). */
    selectCount: (selected: number) => `(${number(selected)} selected)`,
    quote: "Quote",
    reference: "Reference",
    unsupported: "This version of notablia can't show this source's items yet.",
    none: "Nothing matches your filter. Try fewer words.",
    noneInState: "Nothing matches your filter. Try fewer words or choose All.",
    emptyState: "No items here yet.",
    previous: "Previous",
    next: "Next",
    previousKey: "←",
    nextKey: "→",
    position: (number: number, total: number) =>
      `${number.toLocaleString("en")} of ${total.toLocaleString("en")}`,
  },
  // Several items at once (docs/architecture/sources.md, "Select several items").
  selectItems: {
    title: "Select items",
    selectAll: (count: number) => `Select all ${number(count)}`,
    clear: "Clear selection",
    selected: (count: number) => `${number(count)} selected`,
    /** SRC-43 */
    hidden: (count: number) =>
      count === 1
        ? "1 selected item doesn't match your filter. It's changed too."
        : `${number(count)} selected items don't match your filter. They're changed too.`,
    more: "More actions",
    saving: (count: number) => `Saving ${items(count)}…`,
    /** What an action did (SRC-46); a single item is named instead. */
    done: {
      mark: (count: number) => `You won't be asked ${items(count)} again.`,
      unmark: (count: number) => `${items(count)} are learned again.`,
      reset: (count: number) => `${items(count)} are new again.`,
    },
    doneWith: {
      mark: (name: string) => `You won't be asked “${name}” again.`,
      unmark: (name: string) => `“${name}” is learned again.`,
      reset: (name: string) => `“${name}” is new again.`,
    },
  },
  // The source panel (docs/architecture/sources.md, "The source panel").
  source: {
    updateAvailable: "Update available",
    about: "About this source",
    settings: "Settings of this source",
    by: (author: string) => `By ${author}`,
    /** "Paused until 19 December", or until the user resumes (SRC-20). */
    pausedUntil: (until: Date, indefinitely: boolean) =>
      indefinitely ? "Paused until you resume" : `Paused until ${day(until)}`,
    pausedNote: "Its items don't come up in your sessions until then.",
    /** "Updated 12 December: 3 new, 2 changed, 1 removed." (UPD-13) */
    lastUpdate: (at: Date, counts: { added: number; changed: number; removed: number }) =>
      `Updated ${day(at)}: ${changeCounts(counts)}.`,
    /** UPD-23 */
    failingSince: (since: Date) =>
      `notablia couldn't check this source for updates since ${day(since)}.`,
    failure: {
      "not-reachable": "notablia couldn't load the feed.",
      "not-a-feed": "The address no longer serves a notablia feed.",
      invalid: "The feed has errors.",
      "newer-format": "This feed uses a newer format than notablia understands yet.",
      "too-big": "This feed is too big. notablia takes feeds up to 5 MB and 10,000 items.",
    } as Readonly<Record<string, string>>,
    itemsStay: "Your items stay as they are.",
    /** HOST-6: where other sources show their address. */
    addedFromFile: (at: Date) => `Added from a file on ${day(at)}.`,
    addedByAgent: (at: Date) => `Added by your agent on ${day(at)}.`,
    /** UP-9 */
    uploaded: (at: Date) => `Uploaded by your repository on ${day(at)}.`,
    /** MEDIA-14; the word joiner keeps "Wi-Fi" on one line. */
    files: (
      onDevice: number,
      total: number,
      what: "sounds" | "pictures" | "both",
      rest: "arriving" | "waiting" | "noRoom",
    ) => {
      const one = what === "pictures" ? "picture is" : "sound is";
      const many = what === "both" ? "sounds and pictures are" : `${what} are`;
      const here = `${number(onDevice)} of ${number(total)} ${total === 1 ? one : many} on this device.`;
      if (rest === "arriving") return here;
      return `${here} ${rest === "waiting" ? "The rest follow over Wi-\u2060Fi." : "There's no room for the rest."}`;
    },
    /** HOST-7 */
    updateFromFile: "Update from a file",
    /** HOST-11 */
    export: "Export",
    autoUpdate: "Update automatically",
    autoUpdateHint: "New versions are accepted without asking. Progress is always kept.",
    /** UP-11, while it is on and while it is off. */
    autoUpdateUploads: {
      on: "What your repository uploads counts from your next session. Your progress is kept.",
      off: "What your repository uploads waits until you accept it.",
    },
    pause: "Pause",
    resume: "Resume",
    remove: "Remove",
    offline: "You're offline. Changing a source needs a connection.",
    failed: "notablia can't be reached right now. Please try again.",
    pauseDialog: {
      title: (title: string) => `Pause ${title}?`,
      body: "Its items leave your sessions until the pause ends. Your progress waits.",
      week: "For a week",
      month: "For a month",
      indefinitely: "Until I resume",
    },
    removeDialog: {
      title: (title: string) => `Remove ${title}?`,
      body: "Its items leave your sessions and Search. Your progress is kept: if you add this source again, it comes back.",
      confirm: "Remove",
    },
    /** HOST-12: a source from a file is removed for good. */
    removeFileDialog: {
      title: (title: string) => `Remove ${title} for good?`,
      body: "Its items and your progress on them are deleted, on all your devices. Export it first to keep a copy of its items.",
    },
  },
  settings: {
    title: "Settings",
    learning: "Learning",
    // SET-1: the settings, in the order they are listed.
    "new-per-day": {
      label: "New items per day",
      hint: "New items you can start each day",
      less: "Fewer new items per day",
      more: "More new items per day",
    },
    "quotes-per-day": {
      label: "Quotes per day",
      hint: "Quotes that come back each day",
      less: "Fewer quotes per day",
      more: "More quotes per day",
    },
    "session-size": {
      label: "Cards per session",
      hint: "Cards before a session offers Keep going",
      less: "Fewer cards per session",
      more: "More cards per session",
    },
    offline:
      "You're offline. Your changes are saved on this device and reach your account when you're back online.",
  },
  // PROG-1: the copy of the user's progress as a file.
  progress: {
    title: "Your progress",
    intro: "Save a copy of everything you've learned as a file.",
    download: "Download your progress",
    preparing: "Preparing your file…",
    failed: "The file couldn't be made. Please try again.",
  },
  // MCP-1 to MCP-8: the tokens that let a coding agent reach the MCP server.
  accessTokens: {
    title: "Access tokens",
    intro:
      "Let a coding agent, such as Claude Code, or a private repository write sources into notablia.",
    help: "How to connect an agent",
    empty: "You have no tokens.",
    loading: "Loading your tokens…",
    create: "Create a token",
    /** MCP-4 */
    limit: "You have 10 tokens, the most notablia allows. Revoke one to create another.",
    /** MCP-8 */
    offline: "You're offline. Access tokens need a connection.",
    failed: "notablia can't be reached right now. Please try again.",
    /** MCP-1, MCP-5: "Created 19 December · Last used today · Expires 19 March". */
    detail: (token: { createdAt: Date; lastUsedAt: Date | null; expiresAt: Date }, now: Date) =>
      [
        `Created ${dayNear(token.createdAt, now)}`,
        lastUsed(token.lastUsedAt, now),
        token.expiresAt <= now
          ? `Expired on ${dayNear(token.expiresAt, now)}`
          : `Expires ${dayNear(token.expiresAt, now)}`,
      ].join(" · "),
    revoke: "Revoke",
    /** The name of a token's Revoke button for screen readers. */
    revokeLabel: (name: string) => `Revoke ${name}`,
    /** MCP-7 */
    revokeDialog: {
      title: (name: string) => `Revoke ${name}?`,
      body: "Agents and repositories that use it can no longer reach notablia.",
    },
    revoked: (name: string) => `${name} was revoked.`,
  },
  /** MCP-2 */
  createToken: {
    title: "Create a token",
    name: "Name",
    nameHint: "So you know where you use it, such as Claude Code on my laptop.",
    nameMissing: "Enter a name.",
    expiresIn: "Expires in",
    days: { "30": "30 days", "90": "90 days", "365": "1 year" },
    create: "Create",
  },
  /** MCP-3, MCP-6 */
  newToken: {
    title: "Your new token",
    token: "Your token",
    copyNow: "Copy your token now. You won't see it again.",
    copyToken: "Copy your token",
    connect: "Use your token",
    agent: "Where you use it",
    agents: {
      claude: "Claude Code",
      opencode: "opencode",
      codex: "Codex",
      github: "GitHub",
    },
    hints: {
      claude: "Run this in a terminal.",
      opencode: "Run this in a terminal.",
      codex: "Add these lines to ~/.codex/config.toml.",
      github:
        "Run this in the repository that uploads to notablia. Or save the token on GitHub, as the repository's secret NOTABLIA_TOKEN.",
    },
    /** For a repository, in place of "How to connect an agent" (MCP-3). */
    uploadHelp: "How a repository uploads",
    copySetup: (agent: string) => `Copy the setup for ${agent}`,
    done: "Done",
  },
  /** MCP-3: a copy button says that it copied for two seconds. */
  copy: {
    copy: "Copy",
    copied: "Copied",
  },
  addSource: {
    title: "Add something to learn",
    feedAddress: "Feed address",
    hint: "The address of a learn.json file, starting with https://",
    placeholder: "https://example.com/learn.json",
    check: "Check",
    checking: "Checking…",
    offline: "You're offline. Adding a source needs a connection.",
    // CF-4: the catalog of common feeds.
    catalog: "Feeds from notablia",
    catalogIntro: "Free to add, written for anyone who wants to learn these topics.",
    added: "Added",
    // HOST-1: a file that an agent wrote.
    fromFile: "From a file",
    fileHint: "A learn.json file that your agent wrote, for example Claude on your phone.",
    chooseFile: "Choose a file",
    fileHelp: "How to get one from your agent",
    // SRC-12 to SRC-19; a detail sentence follows SRC-13 and SRC-15.
    errors: {
      "invalid-url": "Enter an address that starts with https://.",
      "not-reachable": "notablia couldn't load this address.",
      "not-a-feed": "This address doesn't serve a notablia feed.",
      invalid: "This feed has errors, so notablia can't add it.",
      "newer-format": "This feed uses a newer format than notablia understands yet.",
      "too-big": "This feed is too big. notablia takes feeds up to 5 MB and 10,000 items.",
      "rate-limited": "You've checked many feeds in a short time. Please wait a few minutes.",
      /** HOST-4 */
      "too-many-files":
        "You have 50 sources from files and agents, the most notablia keeps for now. Remove one to add another.",
      failed: "notablia can't be reached right now. Please try again.",
    },
    /** HOST-2: a file that isn't JSON or has no format (SRC-14). */
    fileNotAFeed: "This file isn't a notablia feed.",
  },
  preview: {
    loading: "Loading the feed…",
    by: (author: string) => `by ${author}`,
    /** "19 items: 13 to memorize, 3 to resurface, 3 for reference." (SRC-6) */
    items: (count: number, byPolicy: Readonly<Record<string, number>>) => {
      const lessons = byPolicy.study ?? 0;
      const parts = (
        [
          ["memorize", "to memorize"],
          ["resurface", "to resurface"],
          ["reference", "for reference"],
        ] as const
      )
        .filter(([policy]) => (byPolicy[policy] ?? 0) > 0)
        .map(([policy, words]) => `${number(byPolicy[policy] ?? 0)} ${words}`);
      if (lessons > 0) parts.unshift(lessons === 1 ? "1 lesson" : `${lessons} lessons`);
      return parts.length ? `${items(count)}: ${parts.join(", ")}.` : `${items(count)}.`;
    },
    skipped: (count: number) => `${number(count)} of them can't be learned yet.`,
    // SRC-6, FEED-14, FEED-15: a source's license and the works it is based on.
    license: "License:",
    basedOn: "Based on",
    /** Below a work's title: "by OWASP Foundation, CC-BY-SA-4.0". */
    credit: (author: string | undefined, license: string | undefined) =>
      [author ? `by ${author}` : null, license ?? null].filter(Boolean).join(", "),
    alreadyHave: "You already have this source.",
    add: "Add",
    adding: "Adding…",
    back: "Back",
    // HOST-20, HOST-21: the preview of a new source from an agent.
    newFromAgent: "New from your agent",
    writtenByAgent: (at: Date) => `Written by your agent on ${day(at)}.`,
    discard: "Discard",
    discardDialog: {
      title: (title: string) => `Discard ${title}?`,
      body: "The source your agent wrote is deleted. Ask your agent to write it again if you change your mind.",
      confirm: "Discard",
    },
  },
  session: {
    failed: "notablia couldn't open your cards. Please try again.",
    /** DEV-15 */
    unsaved:
      "This answer couldn't be saved on this device. Check that it has free space, and answer again.",
    markUnsaved:
      "This change couldn't be saved on this device. Check that it has free space, and try again.",
    neverAskAgain: "Never ask again",
    wontBeAsked: (name: string) => `You won't be asked “${name}” again.`,
    undo: "Undo",
    endSession: "End session",
    left: (count: number) => `${number(count)} left`,
    /** The bar of the session (HOME-21), for screen readers. */
    cardsDone: "Cards done",
    cards: (done: number, total: number) => `${number(done)} of ${number(total)} cards`,
    showAnswer: "Show answer",
    openInSource: "Open in source",
    quote: "Quote",
    // Read before the work's title, which the icon shows on screen.
    workType: { book: "Book:", podcast: "Podcast:" },
    yourNote: "Your note",
    feedbackQuestion: "How often should this quote come back?",
    // RES-6: the keys 1 to 3.
    feedback: { less: "Less often", fine: "Fine", more: "More often" },
    // SCH-1: the FSRS grades 1 to 4.
    ratings: { 1: "Again", 2: "Hard", 3: "Good", 4: "Easy" },
    interval,
  },
  // What a quote asks, and its clip (docs/architecture/quotes.md).
  quote: {
    /** QUO-5 */
    whichWork: { book: "Which book is this from?", podcast: "Which episode is this from?" },
    /** QUO-6 */
    whatIsMissing: "What is missing?",
    /** The gap, for screen readers. */
    blank: "blank",
    /** QUO-7 */
    youChose: (title: string) => `You chose: ${title}`,
    /** QUO-9, QUO-10 */
    playClip: "Play the clip",
    stop: "Stop",
  },
  // What an item from notes shows (docs/architecture/exercises.md).
  note: {
    /** A concept's other names. */
    alsoCalled: (names: readonly string[]) => `Also called: ${names.join(", ")}`,
    /** Above a command's other forms. */
    alsoRight: "Also right",
    /** EX-5 */
    typeTheCommand: "Type the command",
    whatIsItCalled: "What is it called?",
    /** The heading of a concept to be named, for screen readers: its term is the answer. */
    nameTheConcept: "Name the concept",
    /** EX-8: above an answer that differs from the right one, and what to do with it. */
    youTyped: "You typed",
    sameOrNot: "Is it the same? Rate yourself.",
  },
  // Putting a list in order and matching (EX-9 to EX-12).
  // A diagram (docs/architecture/diagrams.md).
  diagram: {
    /** A drawing that scrolls sideways, for screen readers (DIA-1). */
    name: "Diagram",
    /** "Browser to CDN: HTTPS" (DIA-6) */
    arrow: (from: string, to: string, text: string | null) =>
      `${from} to ${to}${text === null ? "" : `: ${text}`}`,
    /** An empty place in the list of arrows (DIA-12). */
    place: (number: number) => `place ${number}`,
    /** In the drawing, the place the question is about (DIA-8). */
    marked: "?",
    wrong: (label: string) => `${label} (Wrong)`,
    /** DIA-9 */
    which: "What belongs in the marked place?",
    /** The same for screen readers, with what is around the place (DIA-12). */
    question: (place: string, around: readonly string[]) =>
      [`What belongs in ${place}?`, ...around.map((words) => `${upperFirst(words)}.`)].join(" "),
    onArrow: (number: number, from: string, to: string) => `Arrow ${number}, ${from} to ${to}`,
    rightNext: (label: string, question: string) => `Right. ${label}. ${question}`,
  },
  exercise: {
    /** EX-9: which part of a longer list or comparison is asked. */
    places: (from: number, to: number, all: number) => `Places ${from} to ${to} of ${all}`,
    part: (part: number, parts: number) => `Part ${part} of ${parts}`,
    question: (at: number, all: number) => `${at} of ${all}`,
    /** EX-10 */
    first: "Which one comes first?",
    next: "Which one comes next?",
    notYet: "Not yet. Something else comes before it.",
    placed: (text: string, place: number) => `Right. ${text} has place ${place}.`,
    /** EX-11 */
    whichOne: "Which one is this?",
    trueFor: "Which one is this true for?",
    rightNext: (text: string) => `Right. ${text}`,
    notQuite: (right: string) => `Not quite: ${right}`,
    /** EX-12 */
    mistakes: (count: number) => {
      if (count === 0) return "No mistakes";
      return count === 1 ? "1 mistake" : `${count} mistakes`;
    },
    wrong: "Wrong",
  },
  // A word's cards (VOC-8 to VOC-12).
  word: {
    direction,
    /** VOC-17 */
    play: "Play",
    playWord: (word: string) => `Play “${word}”`,
    /** VOC-18: what a listening card asks, for screen readers; it shows only Play. */
    listen: "Listen to the word",
    /** VOC-19 */
    cantListen: "Can't listen now",
    /** VOC-21 */
    sayIt: (language: string) => `Say it in ${languageName(language)}`,
    speak: "Speak",
    stop: "Stop",
    cantSpeak: "Can't speak now",
    listening: "Listening…",
    whoListens:
      "Your browser turns your voice into text. Chrome sends it to Google for that. notablia only gets the text.",
    /** VOC-22 */
    speechUnavailable: "Speech recognition isn't available right now.",
    /** VOC-24; a full stop follows what was heard, so its own one goes. */
    heardOnce: (heard: string) =>
      `notablia heard: ${heard.replace(/[.!?…]+$/, "")}. Try once more.`,
    heard: (heard: string) => `notablia heard: ${heard}`,
    /** VOC-25 */
    heardNothing: "notablia heard nothing. Try again.",
    typeIt: (language: string) => `Type it in ${languageName(language)}`,
    check: "Check",
    dontKnow: "I don't know",
    right: "Right",
    notQuite: "Not quite",
    youTyped: (typed: string) => `You typed: ${typed}`,
    /** VOC-12 */
    alsoRight: ({ word, startsWith }: { word: string; startsWith: string }) =>
      `${word} is right too, but another word is asked here. It starts with ${startsWith}.`,
    /** "Comes back in 4 days." (VOC-11) */
    comesBack: (interval: Interval) => `Comes back in ${intervalWords(interval)}.`,
    continue: "Continue",
  },
  sourceLearning: {
    learn: "Learn",
    learnFor: (title: string) => `Learn ${title}`,
    extra: (count: number, words: boolean) =>
      `Learn ${count} more new ${words ? (count === 1 ? "word" : "words") : count === 1 ? "item" : "items"}`,
    extraFor: (label: string, title: string) => `${label} from ${title}`,
    done: (title: string) => `Session done: ${title}`,
    ready: (count: number) =>
      `${number(count)} more ${count === 1 ? "is" : "are"} ready in this source.`,
    nothing: "Nothing else is ready in this source.",
    extraNote: "Today's new items are used up. Extra ones add more to your reviews.",
    otherWaiting: (count: number) =>
      `${cards(count)} ${count === 1 ? "is" : "are"} waiting in your other sources.`,
    loading: "Loading what's ready to learn…",
  },
  done: {
    title: "Done for today",
    sessionDone: "Session done",
    wentThrough: (count: number) => `You went through ${cards(count)}.`,
    waiting: (count: number) =>
      count === 1 ? "1 more is waiting today." : `${count} more are waiting today.`,
    nextReview,
    keepGoing: "Keep going",
    backToHome: "Back to the home page",
  },
  // A course's Lessons card in its source panel (CRS-17, CRS-19).
  lessons: {
    title: "Lessons",
    progress: (finished: number, total: number) =>
      finished === total ? "Course finished" : `${finished} of ${total} lessons finished`,
    paused: "Paused. Resume this source to continue its lessons.",
    start: "Start",
    continue: "Continue",
    /** "3. Sessions and ratings" */
    row: (number: number, title: string) => `${number}. ${title}`,
    states: { finished: "Finished", updated: "Updated", next: "Next", locked: "Later" },
  },
  // The lesson screen (CRS-7 to CRS-11).
  lesson: {
    failed: "notablia couldn't open this lesson. Please try again.",
    /** DEV-15 */
    unsaved:
      "This lesson couldn't be saved on this device. Check that it has free space, and try again.",
    leave: "Leave lesson",
    /** "Lesson 3 of 12" */
    which: (number: number, total: number) => `Lesson ${number} of ${total}`,
    /** A missed exercise, back after the last step (CRS-8). */
    onceMore: "Once more",
    /** A finished lesson, read again (CRS-11). */
    readingAgain: "Reading again",
    stepsDone: "Steps done",
    steps: (done: number, total: number) => `${done} of ${total} steps`,
    continue: "Continue",
    leaveDialog: {
      title: "Leave this lesson?",
      body: "Your answers in this lesson aren't kept. Next time, it starts from the beginning.",
      leave: "Leave",
      stay: "Stay",
    },
    finished: "Lesson finished",
    courseFinished: (title: string) => `You finished ${title}.`,
    joined: (count: number) =>
      count === 1 ? "1 item joins your reviews." : `${count} items join your reviews.`,
    endOfLesson: "End of the lesson",
    readAgain: "Reading a lesson again doesn't change your reviews.",
    nextLesson: "Next lesson",
    done: "Done",
  },
  search: {
    field: "Search everything you learn",
    /** For screen readers: the results as a choice. */
    choose: "Results",
    // SEARCH-4: the filter's name for screen readers, and its choices.
    filter: "Policy",
    filters: {
      all: "All",
      study: "Lessons",
      memorize: "Cards",
      resurface: "Quotes",
      reference: "Reference",
    },
    /** A result's source and what it is: "Security notes · Reference" (SEARCH-11). */
    detail: (source: string, policy: keyof typeof itemWords) => `${source} · ${itemWords[policy]}`,
    policy: (policy: keyof typeof itemWords) => itemWords[policy],
    // SEARCH-8, SEARCH-9: the lists before a query.
    recent: "Recently opened",
    referenceItems: "Reference items",
    hint: "Search your items by a word from their term, text or source.",
    results: "Results",
    count: (count: number) => items(count),
    nothing: "Nothing matches your search. Try fewer words or another filter.",
    noSources: "Add a source to search its items.",
    showMore: "Show more",
    // SEARCH-13: an opened item's status.
    status: {
      new: "New, not learned yet",
      marked: "Never asked again",
      due: "Due now",
      later: nextReviewLine,
      notBack: "Hasn't come back yet",
      cameBack: (daysAgo: number) =>
        daysAgo === 0
          ? "Came back today"
          : daysAgo === 1
            ? "Came back yesterday"
            : `Came back ${daysAgo} days ago`,
      reference: "For reference, never in sessions",
      /** "Lesson 3 of 12 · Finished" */
      lesson: (number: number, total: number, state: string) =>
        `Lesson ${number} of ${total} · ${state}`,
      /** "English to German: Next review in 8 days" */
      direction: (name: string, state: string) => `${name}: ${state}`,
      /** An item waiting for its lesson (CRS-4). */
      gated: (lesson: string) => `Comes with the lesson ${lesson}`,
    },
    openLesson: "Open lesson",
    learnAgain: "Learn again",
  },
  // Starting over (docs/architecture/scheduling.md, "Start over").
  startOver: {
    action: "Start over",
    /** SCH-33 */
    title: ({ name, items: count }: { name: string | null; items: number }) =>
      `Start over with ${name === null ? items(count) : `“${name}”`}?`,
    /** What happens to how many, and what is lost, each part only when it applies. */
    text: (loss: { name: string | null; items: number; schedules: number; marks: number }) => {
      const { name, items: all, schedules, marks } = loss;
      const some = (count: number) => (count === all ? `all ${number(all)}` : number(count));
      const lost = [
        schedules > 0 &&
          (name !== null
            ? "it loses its schedule"
            : `${some(schedules)} ${schedules === 1 ? "loses its" : "lose their"} schedule`),
        marks > 0 &&
          `${name !== null ? "it's" : `${some(marks)} ${marks === 1 ? "is" : "are"}`} no longer marked Never ask again`,
      ]
        .filter(Boolean)
        .join(", and ");
      return [
        name !== null ? "It's new again." : `All ${number(all)} are new again.`,
        lost && `${lost.charAt(0).toUpperCase()}${lost.slice(1)}.`,
        "This can't be undone.",
      ]
        .filter(Boolean)
        .join(" ");
    },
    /** SRC-48 */
    source: {
      title: (title: string) => `Start over with ${title}?`,
      text: ({
        schedules,
        lessons,
        marks,
      }: {
        schedules: number;
        lessons: number;
        marks: number;
      }) =>
        [
          schedules > 0 &&
            `${losesSchedule(schedules)} and ${schedules === 1 ? "is" : "are"} new again.`,
          lessons > 0 &&
            `${lessons === 1 ? "1 finished lesson is" : `${number(lessons)} finished lessons are`} unfinished again, so you start from the first one.`,
          marks > 0 &&
            `${items(marks)} you marked Never ask again ${marks === 1 ? "stays as it is" : "stay as they are"}.`,
          "This can't be undone.",
        ]
          .filter(Boolean)
          .join(" "),
      busy: "Starting over…",
      done: (title: string) => `You start over with ${title}.`,
    },
  },
  // Progress on the home page (docs/architecture/statistics.md).
  statistics: {
    // STAT-6
    remembered: "Remembered",
    /** "91%" */
    share: (share: number) => `${Math.round(share * 100)}%`,
    rememberedOf: (remembered: number, total: number) =>
      `You remembered ${number(remembered)} of ${number(total)} cards when they came back in the last 30 days. notablia aims for about 90%.`,
    notEnough: (needed: number, soFar: number) =>
      `Not enough reviews yet. Your share shows after ${needed} cards have come back, ${soFar} so far.`,
    // STAT-7
    history: "Last 30 days",
    historyTotal: (count: number, days: number) =>
      `${cards(count)} on ${days === 1 ? "1 day" : `${days} days`}.`,
    historyEmpty: "No cards in the last 30 days.",
    // STAT-9
    forecast: "Coming up",
    forecastTotal: (tomorrow: number, week: number) =>
      `${cards(tomorrow)} tomorrow, ${week} in the next 7 days.`,
    forecastHint: "New items, and cards you forget, come on top.",
    forecastEmpty: "No reviews due in the next 14 days.",
    // STAT-13, STAT-14: the charts' days.
    today: "Today",
    tomorrow: "Tomorrow",
    day: learningDay,
    /** "24 December: 21 cards", for screen readers. */
    dayCount: (isoDay: string, count: number) => `${learningDay(isoDay)}: ${cards(count)}`,
    // STAT-11
    everything: "Everything you learn",
    known: (count: number) => `${number(count)} known`,
    learning: (count: number) => `${number(count)} learning`,
    notStarted: (count: number) => `${number(count)} not started`,
    // STAT-12
    quotes: "Quotes",
    cameBack: "came back",
    more: "more often",
    less: "less often",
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
