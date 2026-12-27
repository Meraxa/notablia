// The concept: a term and its explanation, learned with a flip card, or a
// cheat sheet that is only looked up (policy reference).
// docs/architecture/feed-format.md, "Concept"
import { type ImageObject, imageContent, storedImage, usedFiles } from "../media.ts";
import { normalizeBody, normalizeTerm } from "../normalize.ts";
import type { Kind } from "./kind.ts";

export interface ConceptContent {
  term: string;
  body: string;
  image?: ImageObject;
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
    image: {
      description:
        "A picture that belongs to the explanation, shown above the body. Its file comes with an upload; leave it out of a file the user adds in the app and of what an agent writes through the MCP server.",
      $ref: "#/$defs/image",
    },
  },
  required: ["term", "body"],
  skills: ["recall"],
  tested: ["term", "body"],
  revisionContent: (item) => [
    item.kind,
    normalizeTerm(item.term),
    normalizeBody(item.body),
    ...imageContent(item.image),
  ],
  files: ({ image }) => usedFiles({ image }),
  content: ({ term, body, image }) => ({
    term,
    body,
    ...(image === undefined ? {} : { image: storedImage(image) }),
  }),
};
