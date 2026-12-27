import type { NoteShown } from "@/kinds";

// Items from notes for stories, one of each kind M11b adds.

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
