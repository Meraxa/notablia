import { type NoteShown, noteOf } from "@/kinds";

// Items from notes for stories and tests, one of each kind.

type Sample<Kind extends NoteShown["kind"]> = {
  headline: string;
  content: NoteShown & { kind: Kind };
};

export const COMMAND: Sample<"command"> = {
  headline: "Undo the last commit, but keep its changes staged",
  content: {
    kind: "command",
    command: "git reset --soft HEAD~1",
    accept: ["git reset --soft HEAD^"],
    note: "`HEAD~1` is the commit before the last one.",
  },
};

export const LIST: Sample<"list"> = {
  headline: "OWASP Top 10 (2025)",
  content: {
    kind: "list",
    ordered: true,
    entries: [
      ["Broken Access Control", "Users reach data or functions they have no permission for"],
      ["Security Misconfiguration", "Insecure defaults, or error messages that say too much"],
      ["Software Supply Chain Failures", "Vulnerable or manipulated dependencies"],
      ["Cryptographic Failures", "Sensitive data is encrypted weakly, or not at all"],
      ["Injection", "Untrusted input is run as part of a command or a query"],
      ["Insecure Design", "The architecture lacks a control that no code can add later"],
      ["Authentication Failures", "Weak sign-in and sessions"],
      ["Software or Data Integrity Failures", "Updates and data are trusted without a check"],
      ["Security Logging and Alerting Failures", "Nobody notices an attack"],
      ["Mishandling of Exceptional Conditions", "Errors leave the system open"],
    ].map(([text = "", detail = ""]) => ({ text, detail })),
    note: null,
  },
};

export const COMPARISON: Sample<"comparison"> = {
  headline: "Entity or value object?",
  content: {
    kind: "comparison",
    sides: ["Entity", "Value object"],
    statements: [
      { text: "Two with the same attributes are still different", side: "Entity" },
      { text: "Can't be changed once it is created", side: "Value object" },
      { text: "An order in a shop", side: "Entity" },
      { text: "A date range", side: "Value object" },
      { text: "Is tracked over a long time", side: "Entity" },
      { text: "Belongs to something else and goes with it", side: "Value object" },
    ],
    note: null,
  },
};

/** A diagram from its fields in a feed, as the app reads them. */
function diagram(headline: string, fields: Record<string, unknown>): Sample<"diagram"> {
  const note = noteOf({ kind: "diagram", content: { title: headline, ...fields } });
  if (note?.content.kind !== "diagram") throw new Error("not a diagram");
  return { headline, content: note.content };
}

/** Arrows from lines such as "A > B: text". */
const arrows = (...lines: string[]) =>
  lines.map((line) => {
    const [ends = "", text] = line.split(": ");
    const [from, to] = ends.split(" > ");
    return { from, to, ...(text === undefined ? {} : { text }) };
  });

export const FLOW = diagram("A request to a web application", {
  type: "flow",
  boxes: ["Browser", "CDN", "Reverse proxy", "App server 1", "App server 2", "Database"],
  arrows: arrows(
    "Browser > CDN: HTTPS",
    "CDN > Reverse proxy: only what it doesn't have",
    "Reverse proxy > App server 1",
    "Reverse proxy > App server 2",
    "App server 1 > Database",
    "App server 2 > Database",
  ),
  hide: ["CDN", "Reverse proxy", "Database"],
  note: "The reverse proxy **spreads the requests** over the servers.",
});

export const HANDSHAKE = diagram("TCP three-way handshake", {
  type: "sequence",
  boxes: ["Client", "Server"],
  arrows: arrows("Client > Server: SYN", "Server > Client: SYN-ACK", "Client > Server: ACK"),
});

export const CIRCLE = diagram("The cycle of test-driven development", {
  type: "flow",
  boxes: ["Red", "Green", "Refactor"],
  arrows: arrows(
    "Red > Green: write just enough code",
    "Green > Refactor: clean up",
    "Refactor > Red: write the next failing test",
  ),
});

/** Four boxes next to each other, and an arrow that goes back (FEED-20). */
export const WIDEST_FLOW = diagram("What an order sets off", {
  type: "flow",
  boxes: [
    "Order placed",
    "Message queue",
    "Payment",
    "Warehouse",
    "Newsletter",
    "Archive",
    "Shipping",
  ],
  arrows: arrows(
    "Order placed > Message queue: event",
    "Message queue > Payment: charge",
    "Message queue > Warehouse: pack",
    "Message queue > Newsletter: thank",
    "Message queue > Archive: every event",
    "Payment > Shipping: paid",
    "Warehouse > Shipping: packed",
    "Payment > Message queue: try again",
  ),
  hide: ["Payment", "Warehouse", "Newsletter", "Archive"],
});

/** Eight rows (FEED-20). */
export const HIGHEST_FLOW = diagram("From a commit to production", {
  type: "flow",
  boxes: ["Commit", "Pull request", "Checks", "Review", "Merge", "Build", "Preview", "Production"],
  arrows: arrows(
    "Commit > Pull request: push",
    "Pull request > Checks: starts",
    "Checks > Review: all pass",
    "Review > Merge: approved",
    "Review > Commit: changes asked for",
    "Merge > Build: on main",
    "Build > Preview: deploys",
    "Preview > Production: looks right",
  ),
  hide: ["Checks", "Review", "Build", "Preview"],
});

/** Four sides, and a word too long for its box (DIA-5). */
export const LONG_EXCHANGE = diagram("Sign in with OAuth 2.0 (authorization code)", {
  type: "sequence",
  boxes: ["Browser", "App", "Authorizationserver", "API"],
  arrows: arrows(
    "Browser > App: Sign in",
    "App > Browser: Redirect to the auth server",
    "Browser > Authorizationserver: Password and consent",
    "Authorizationserver > Browser: Redirect with a code",
    "Browser > App: Code",
    "App > Authorizationserver: Code and client secret",
    "Authorizationserver > App: Access token",
    "App > API: Request with the token",
  ),
});
