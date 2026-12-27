// The command: something to type, such as a git command, with what it does.
// docs/architecture/feed-format.md, "Command"; docs/architecture/exercises.md
import { normalizeBody, normalizeTerm } from "../normalize.ts";
import type { Kind } from "./kind.ts";

export interface CommandContent {
  task: string;
  command: string;
  accept?: string[];
  note?: string;
}

export interface CommandItem extends CommandContent {
  id: string;
  kind: "command";
  policy: "memorize" | "reference";
  url?: string;
  revision: string;
}

/** A command keeps its spaces and capitals: both can matter to a shell. */
const normalizeCommand = (command: string) => command.normalize("NFC").trim();

export const command: Kind<{ kind: "command" } & CommandContent> = {
  kind: "command",
  description:
    "A command to type, such as one for git or kubectl. The user sees what it should do and types it. notablia only compares the text and never runs a command.",
  policies: ["memorize", "reference"],
  fields: {
    task: {
      description:
        "What the command does, the front of its card, clear enough that only one command fits. Plain text.",
      type: "string",
      minLength: 1,
      maxLength: 200,
    },
    command: {
      description:
        "The command, on one line. A name between < and >, such as <file>, stands for something the user fills in: any one word counts as right for it. Write a redirection with a space, such as sort < names.txt. Plain text.",
      $ref: "#/$defs/commandLine",
    },
    accept: {
      description: "Other commands that count as right when the user types them.",
      type: "array",
      maxItems: 10,
      items: { $ref: "#/$defs/commandLine" },
    },
    note: {
      description: "Anything worth knowing about the command. Markdown.",
      type: "string",
      minLength: 1,
      maxLength: 2000,
    },
  },
  required: ["task", "command"],
  skills: ["recall"],
  tested: ["task", "command"],
  revisionContent: (item) => [
    item.kind,
    normalizeTerm(item.task),
    normalizeCommand(item.command),
    (item.accept ?? []).map(normalizeCommand),
    normalizeBody(item.note ?? ""),
  ],
  content: ({ task, command, accept, note }) => ({
    task,
    command,
    // An empty list has the revision of a missing one, so it is stored as one (KIND-3).
    ...(accept === undefined || accept.length === 0 ? {} : { accept }),
    ...(note === undefined ? {} : { note }),
  }),
};
