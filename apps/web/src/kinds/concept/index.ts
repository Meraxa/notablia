// The concept in the app: a term and its explanation, learned with a flip
// card or looked up as a cheat sheet (policy reference).
// docs/architecture/feed-format.md, "Concept", and search.md.

// Types only: the package's index also loads the feed check, whose schema
// compiler needs eval, which the app's CSP forbids (APP-9).
import type { ConceptContent } from "@notablia/feed";
import { markdownText } from "@/lib/markdown";
import type { AppKind } from "../kind";

export type { ConceptContent };

/** What a concept shows under its term: its explanation. */
export interface ConceptShown {
  kind: "concept";
  body: string;
}

export const concept: AppKind<ConceptContent, ConceptShown> = {
  kind: "concept",
  policies: ["memorize", "reference"],
  markdownFields: ["body"],
  read({ term, body }) {
    return typeof term === "string" && typeof body === "string" ? { term, body } : null;
  },
  headline: (content) => content.term,
  searchable: ({ term, body }) => ({ name: term, text: [term, markdownText(body)] }),
  shown: ({ body }) => ({ kind: "concept", body }),
};
