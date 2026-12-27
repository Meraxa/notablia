// The list in the app: entries in an order, or with a detail each.
// docs/architecture/exercises.md and search.md.

import { markdownText } from "@/lib/markdown";
import type { AppKind } from "../kind";
import { objects, text } from "../read";

export interface ListEntry {
  text: string;
  detail: string | null;
}

/** What a list shows under its title: its entries, numbered when their order matters, and its note. */
export interface ListShown {
  kind: "list";
  ordered: boolean;
  entries: readonly ListEntry[];
  note: string | null;
}

export interface ListContent extends ListShown {
  title: string;
}

/** The entries of a list's `entries` field. */
export const listEntries = (value: unknown): ListEntry[] =>
  objects(value).flatMap((entry) =>
    typeof entry.text === "string" ? [{ text: entry.text, detail: text(entry.detail) }] : [],
  );

export const list: AppKind<ListContent, ListShown> = {
  kind: "list",
  policies: ["memorize", "reference"],
  markdownFields: ["note"],
  read({ title, ordered, entries, note }) {
    if (typeof title !== "string" || !Array.isArray(entries)) return null;
    return {
      kind: "list",
      title,
      ordered: ordered === true,
      entries: listEntries(entries),
      note: text(note),
    };
  },
  headline: ({ title }) => title,
  searchable: ({ title, entries, note }) => ({
    name: title,
    text: [
      title,
      ...entries.flatMap(({ text, detail }) => (detail ? [text, detail] : [text])),
      ...(note ? [markdownText(note)] : []),
    ],
  }),
  shown: ({ title: _, ...shown }) => shown,
};
