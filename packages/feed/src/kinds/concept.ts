// The concept: a term and its explanation, learned with a flip card, or a
// cheat sheet that is only looked up (policy reference).
// docs/architecture/feed-format.md, "Concept"
import { normalizeBody, normalizeTerm } from "../normalize.ts";
import type { Kind } from "./kind.ts";

export interface ConceptContent {
  term: string;
  body: string;
}

export interface ConceptItem extends ConceptContent {
  id: string;
  kind: "concept";
  policy: "memorize" | "reference";
  url?: string;
  revision: string;
}

export const concept: Kind<{ kind: "concept" } & ConceptContent> = {
  kind: "concept",
  description:
    "A concept: a term and its explanation, such as a ## section of a notes page. With the policy memorize, it is learned with a flip card. With the policy reference, it is a cheat sheet that is never scheduled and only found by search; its body usually holds a table or a list.",
  policies: ["memorize", "reference"],
  fields: {
    term: {
      description:
        "The concept's name, the front of its flip card or the title of a cheat sheet. Plain text.",
      type: "string",
      minLength: 1,
      maxLength: 200,
    },
    body: {
      description:
        "The explanation, the back of its flip card, or a cheat sheet's content. Markdown, including tables.",
      type: "string",
      minLength: 1,
      maxLength: 10000,
    },
  },
  required: ["term", "body"],
  skills: ["recall"],
  tested: ["term", "body"],
  revisionContent: (item) => [item.kind, normalizeTerm(item.term), normalizeBody(item.body)],
  content: ({ term, body }) => ({ term, body }),
};
