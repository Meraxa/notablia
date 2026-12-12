// The quote in the app: a quote from a book or a podcast, which resurfaces
// now and then.
// docs/architecture/feed-format.md, "Quote", and search.md.

// Types only: the package's index also loads the feed check, whose schema
// compiler needs eval, which the app's CSP forbids (APP-9).
import type { QuoteContent as FeedQuoteContent, QuoteWork } from "@notablia/feed";
import { markdownText } from "@/lib/markdown";
import type { AppKind } from "../kind";

/** A type with its optional fields always present, as null when the feed leaves them out. */
type WithNulls<T> = {
  [K in keyof T]-?: undefined extends T[K] ? Exclude<T[K], undefined> | null : T[K];
};

/** A quote's content as the app reads it: a missing author or note is null. */
export type QuoteContent = WithNulls<Omit<FeedQuoteContent, "work">> & {
  work: WithNulls<QuoteWork>;
};

/** What a quote shows under its first words: the quote itself, its work and the author's note. */
export type QuoteShown = { kind: "quote" } & QuoteContent;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export const quote: AppKind<QuoteContent, QuoteShown> = {
  kind: "quote",
  policies: ["resurface"],
  markdownFields: ["text", "note"],
  read({ text, work, note }) {
    if (typeof text !== "string" || !isRecord(work)) return null;
    const { type, title, author } = work;
    if ((type !== "book" && type !== "podcast") || typeof title !== "string") return null;
    return {
      text,
      work: { type, title, author: typeof author === "string" ? author : null },
      note: typeof note === "string" ? note : null,
    };
  },
  headline: (content) => markdownText(content.text),
  searchable: ({ text, work, note }) => ({
    name: work.title,
    text: [markdownText(text), work.title, work.author ?? "", note ? markdownText(note) : ""],
  }),
  shown: (content) => ({ kind: "quote", ...content }),
};
