// The concept in the app: a term and its explanation, learned with a flip
// card or looked up as a cheat sheet (policy reference).
// docs/architecture/feed-format.md, "Concept", and search.md.

// Types only: the package's index also loads the feed check, whose schema
// compiler needs eval, which the app's CSP forbids (APP-9).
import type { ConceptContent as FeedConceptContent } from "@notablia/feed";
import { markdownText } from "@/lib/markdown";
import { type ItemImage, itemImage } from "../files";
import type { AppKind } from "../kind";

/** A concept's content as the app reads it: a missing picture is null. */
export interface ConceptContent extends Pick<FeedConceptContent, "term" | "body"> {
  image: ItemImage | null;
}

/** What a concept shows under its term: its explanation, with its picture above it. */
export interface ConceptShown {
  kind: "concept";
  body: string;
  image: ItemImage | null;
}

export const concept: AppKind<ConceptContent, ConceptShown> = {
  kind: "concept",
  policies: ["memorize", "reference"],
  markdownFields: ["body"],
  read({ term, body, image }) {
    return typeof term === "string" && typeof body === "string"
      ? { term, body, image: itemImage(image) }
      : null;
  },
  files: ({ image }) => ({ sounds: [], pictures: image ? [image.sha256] : [] }),
  headline: (content) => content.term,
  searchable: ({ term, body }) => ({ name: term, text: [term, markdownText(body)] }),
  shown: ({ body, image }) => ({ kind: "concept", body, image }),
};
