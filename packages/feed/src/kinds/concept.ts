// The concept: a term and its explanation, learned with a flip card.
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
  policy: "memorize";
  url?: string;
  revision: string;
}

export const concept: Kind<{ kind: "concept" } & ConceptContent> = {
  kind: "concept",
  description:
    "A concept: a term and its explanation, such as a ## section of a notes page. It is learned with a flip card.",
  policies: ["memorize"],
  fields: {
    term: {
      description: "The concept's name, the front of its flip card. Plain text.",
      type: "string",
      minLength: 1,
      maxLength: 200,
    },
    body: {
      description: "The explanation, the back of its flip card. Markdown.",
      type: "string",
      minLength: 1,
      maxLength: 10000,
    },
  },
  required: ["term", "body"],
  skills: ["recall"],
  revisionContent: (item) => [item.kind, normalizeTerm(item.term), normalizeBody(item.body)],
  content: ({ term, body }) => ({ term, body }),
};
