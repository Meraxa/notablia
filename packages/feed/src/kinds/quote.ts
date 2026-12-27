// The quote: a quote from a book or a podcast, which resurfaces now and then.
// docs/architecture/feed-format.md, "Quote"
import { type MediaObject, storedMedia, usedFiles } from "../media.ts";
import { normalizeBody, normalizeTerm } from "../normalize.ts";
import type { Kind } from "./kind.ts";

export interface QuoteWork {
  type: "book" | "podcast";
  title: string;
  author?: string;
}

export interface QuoteContent {
  text: string;
  work: QuoteWork;
  note?: string;
  phrase?: string;
  clip?: MediaObject;
}

export interface QuoteItem extends QuoteContent {
  id: string;
  kind: "quote";
  policy: "resurface";
  url?: string;
  revision: string;
}

export const quote: Kind<{ kind: "quote" } & QuoteContent> = {
  kind: "quote",
  description:
    "A quote from a book or a podcast. It isn't memorized: it resurfaces now and then, a few quotes a day.",
  policies: ["resurface"],
  fields: {
    text: {
      description: "The quote. Markdown.",
      type: "string",
      minLength: 1,
      maxLength: 2000,
    },
    work: {
      description: "The book or podcast episode the quote comes from.",
      type: "object",
      required: ["type", "title"],
      properties: {
        type: { description: "Whether it is a book or a podcast.", enum: ["book", "podcast"] },
        title: {
          description: "The book's title, or the podcast episode's title. Plain text.",
          type: "string",
          minLength: 1,
          maxLength: 200,
        },
        author: {
          description: "The book's author, or the podcast's name. Plain text.",
          type: "string",
          minLength: 1,
          maxLength: 200,
        },
      },
      patternProperties: { "^x-": true },
      additionalProperties: false,
    },
    note: {
      description: "The author's own thought about the quote. Markdown.",
      type: "string",
      minLength: 1,
      maxLength: 2000,
    },
    phrase: {
      description:
        "The words that matter most, which the app sometimes leaves out for the user to fill in: at most 6 words, copied from the text letter by letter, that stand in it exactly once. Plain text, without Markdown signs.",
      type: "string",
      minLength: 2,
      maxLength: 60,
    },
    clip: {
      description:
        "The moment of the podcast in which the quote is said, as a sound the user can play. Only for a podcast. Its file comes with an upload; leave it out of a file the user adds in the app and of what an agent writes through the MCP server.",
      $ref: "#/$defs/media",
    },
  },
  required: ["text", "work"],
  skills: ["resurface"],
  tested: ["text"],
  revisionContent: (item) => [
    item.kind,
    normalizeBody(item.text),
    normalizeTerm(item.work.type),
    normalizeTerm(item.work.title),
    normalizeTerm(item.work.author ?? ""),
    normalizeBody(item.note ?? ""),
    // Each only when there is one, so quotes without them keep the revision they had
    // before the fields existed. Objects, so one is never taken for the other.
    ...(item.phrase === undefined ? [] : [{ phrase: normalizeTerm(item.phrase) }]),
    ...(item.clip ? [{ clip: item.clip.sha256 }] : []),
  ],
  files: ({ clip }) => usedFiles({ clip }),
  content: ({ text, work, note, phrase, clip }) => ({
    text,
    work: {
      type: work.type,
      title: work.title,
      ...(work.author === undefined ? {} : { author: work.author }),
    },
    ...(note === undefined ? {} : { note }),
    ...(phrase === undefined ? {} : { phrase }),
    ...(clip === undefined ? {} : { clip: storedMedia(clip) }),
  }),
};
