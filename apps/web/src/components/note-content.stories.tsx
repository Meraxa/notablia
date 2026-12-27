import type { NoteShown } from "@/kinds";
import { NoteContent } from "./note-content";
import { COMMAND, COMPARISON, FLOW, LIST } from "./note-content.sample";

export default { title: "Components / Note content" };

const story = (content: NoteShown) => () => (
  <div className="grid max-w-lg gap-3">
    <NoteContent content={content} />
  </div>
);

/** A concept with other names. */
export const Concept = story({
  kind: "concept",
  body: "An attacker's script runs in **someone else's browser**, on a page they trust.",
  image: null,
  accept: ["XSS"],
});

/** A command, others that are right too, and its note. */
export const Command = story(COMMAND.content);

/** A command that is wider than a phone wraps. */
export const LongCommand = story({
  kind: "command",
  command:
    "kubectl get pods --all-namespaces --field-selector=status.phase=Failed --output=jsonpath='{.items[*].metadata.name}'",
  accept: [],
  note: null,
});

/** Spaces that matter show as they are. */
export const CommandWithSpaces = story({
  kind: "command",
  command: "grep 'not  found' app.log",
  accept: ["grep -e 'not  found' app.log", "rg 'not  found' app.log"],
  note: null,
});

/** A list in an order, with details. */
export const List = story(LIST.content);

/** A list without an order or details. */
export const PlainList = story({
  kind: "list",
  ordered: false,
  entries: ["Atomicity", "Consistency", "Isolation", "Durability"].map((text) => ({
    text,
    detail: null,
  })),
  note: "The four properties of a **database transaction**.",
});

/** A diagram with its note beside it (DIA-13). */
export const Diagram = story(FLOW.content);

/** A comparison of two things. */
export const Comparison = story(COMPARISON.content);

/** A comparison of three things: the third wraps on a phone. */
export const ThreeSides = story({
  kind: "comparison",
  sides: ["Authentication", "Authorization", "Accounting"],
  statements: [
    { text: "Checks who you are", side: "Authentication" },
    { text: "A password", side: "Authentication" },
    { text: "Checks what you may do", side: "Authorization" },
    { text: "A role", side: "Authorization" },
    { text: "Records what you did", side: "Accounting" },
    { text: "An audit log", side: "Accounting" },
  ],
  note: null,
});
