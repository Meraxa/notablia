// The list: things that belong together, in an order or with a detail each.
// docs/architecture/feed-format.md, "List"; docs/architecture/exercises.md
import { normalizeBody, normalizeTerm } from "../normalize.ts";
import type { Kind } from "./kind.ts";

export interface ListEntry {
  text: string;
  detail?: string;
}

export interface ListContent {
  title: string;
  ordered?: boolean;
  entries: ListEntry[];
  note?: string;
}

export interface ListItem extends ListContent {
  id: string;
  kind: "list";
  policy: "memorize" | "reference";
  url?: string;
  revision: string;
}

export const list: Kind<{ kind: "list" } & ListContent> = {
  kind: "list",
  description:
    "Things that belong together, such as the OWASP Top 10. A list with an order is put in order, and one whose entries all have a detail is practised by matching each detail to its entry.",
  policies: ["memorize", "reference"],
  fields: {
    title: {
      description: "What the list holds, the front of its card. Plain text.",
      type: "string",
      minLength: 1,
      maxLength: 200,
    },
    ordered: {
      description:
        "true when the order of the entries is worth knowing. It is then practised, and the entries show with their numbers.",
      type: "boolean",
    },
    entries: {
      description:
        "The entries, in their order. No two have the same text or the same detail (FEED-18).",
      type: "array",
      minItems: 3,
      maxItems: 20,
      items: {
        description: "An entry of the list.",
        type: "object",
        required: ["text"],
        properties: {
          text: {
            description: "The entry. Plain text.",
            type: "string",
            minLength: 1,
            maxLength: 200,
          },
          detail: {
            description:
              "What tells the entry from the others, without naming it. Give one to every entry or to none. Plain text.",
            type: "string",
            minLength: 1,
            maxLength: 300,
          },
        },
        patternProperties: { "^x-": true },
        additionalProperties: false,
      },
    },
    note: {
      description: "Anything worth knowing about the list. Markdown.",
      type: "string",
      minLength: 1,
      maxLength: 2000,
    },
  },
  required: ["title", "entries"],
  skills: ["recall"],
  tested: ["title", "entries"],
  revisionContent: (item) => [
    item.kind,
    normalizeTerm(item.title),
    item.ordered ?? false,
    item.entries.map(({ text, detail }) => [normalizeTerm(text), normalizeTerm(detail ?? "")]),
    normalizeBody(item.note ?? ""),
  ],
  content: ({ title, ordered, entries, note }) => ({
    title,
    // false has the revision of a missing one, so it is stored as one (KIND-3).
    ...(ordered ? { ordered } : {}),
    entries: entries.map(({ text, detail }) => ({
      text,
      ...(detail === undefined ? {} : { detail }),
    })),
    ...(note === undefined ? {} : { note }),
  }),
};
