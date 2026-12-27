// The concept in the app: a term and its explanation, learned with a flip
// card or looked up as a cheat sheet (policy reference).
// docs/architecture/feed-format.md, "Concept", and search.md.

// Types only: the package's index also loads the feed check, whose schema
// compiler needs eval, which the app's CSP forbids (APP-9).
import type { ConceptContent as FeedConceptContent } from "@notablia/feed";
import { markdownText } from "@/lib/markdown";
import { type ItemImage, itemImage } from "../files";
import type { AppKind } from "../kind";
import { texts } from "../read";

/** A concept's content as the app reads it: a missing picture is null, missing other names are none. */
export interface ConceptContent extends Pick<FeedConceptContent, "term" | "body"> {
  image: ItemImage | null;
  /** Other names of it, which are right too when the term is typed (EX-7). */
  accept: readonly string[];
}

/** What a concept shows under its term: its explanation, with its picture above it, and its other names. */
export interface ConceptShown {
  kind: "concept";
  body: string;
  image: ItemImage | null;
  accept: readonly string[];
}

export const concept: AppKind<ConceptContent, ConceptShown> = {
  kind: "concept",
  policies: ["memorize", "reference"],
  markdownFields: ["body"],
  read({ term, body, image, accept }) {
    return typeof term === "string" && typeof body === "string"
      ? { term, body, image: itemImage(image), accept: texts(accept) }
      : null;
  },
  files: ({ image }) => ({ sounds: [], pictures: image ? [image.sha256] : [] }),
  headline: (content) => content.term,
  searchable: ({ term, body, accept }) => ({
    name: term,
    text: [term, ...accept, markdownText(body)],
  }),
  shown: ({ body, image, accept }) => ({ kind: "concept", body, image, accept }),
};
