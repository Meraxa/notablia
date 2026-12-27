// The command in the app: what it does, and the command to type.
// docs/architecture/exercises.md and search.md.

import { markdownText } from "@/lib/markdown";
import type { AppKind } from "../kind";
import { text, texts } from "../read";

/** What a command shows under its task: the command, others that are right too, and its note. */
export interface CommandShown {
  kind: "command";
  command: string;
  accept: readonly string[];
  note: string | null;
}

export interface CommandContent extends CommandShown {
  task: string;
}

export const command: AppKind<CommandContent, CommandShown> = {
  kind: "command",
  policies: ["memorize", "reference"],
  markdownFields: ["note"],
  read({ task, command, accept, note }) {
    return typeof task === "string" && typeof command === "string"
      ? { kind: "command", task, command, accept: texts(accept), note: text(note) }
      : null;
  },
  headline: ({ task }) => task,
  searchable: ({ task, command, accept, note }) => ({
    name: task,
    text: [task, command, ...accept, ...(note ? [markdownText(note)] : [])],
  }),
  shown: ({ task: _, ...shown }) => shown,
};
