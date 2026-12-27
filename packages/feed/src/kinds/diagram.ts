// The diagram: boxes and the arrows between them, which the app draws.
// docs/architecture/feed-format.md, "Diagram"; docs/architecture/diagrams.md
import { normalizeBody, normalizeTerm } from "../normalize.ts";
import type { Kind } from "./kind.ts";

export interface Arrow {
  /** Two different boxes, as `boxes` has them (FEED-19). */
  from: string;
  to: string;
  /** Every arrow of a `sequence` has one. */
  text?: string;
}

export interface DiagramContent {
  title: string;
  type: "flow" | "sequence";
  boxes: string[];
  arrows: Arrow[];
  /** The labels the exercise asks for (DIA-7). */
  hide?: string[];
  note?: string;
}

export interface DiagramItem extends DiagramContent {
  id: string;
  kind: "diagram";
  policy: "memorize" | "reference";
  url?: string;
  revision: string;
}

const label = (description: string) => ({
  description,
  type: "string",
  minLength: 1,
  maxLength: 40,
});

export const diagram: Kind<{ kind: "diagram" } & DiagramContent> = {
  kind: "diagram",
  description:
    "Boxes and the arrows between them, which the app draws: a flow from top to bottom, such as the way of a request, or a sequence of what two to four sides send each other. The user puts hidden labels back into their places. Never Mermaid or a picture.",
  policies: ["memorize", "reference"],
  fields: {
    title: {
      description: "What the diagram shows, the front of its card. Plain text.",
      type: "string",
      minLength: 1,
      maxLength: 200,
    },
    type: {
      description:
        "flow: boxes from top to bottom, with arrows from one to the next. sequence: two to four sides next to each other, and what they send each other in turn.",
      type: "string",
      enum: ["flow", "sequence"],
    },
    boxes: {
      description:
        "The names of the boxes, no two the same; the box where a flow starts comes first. In a sequence, the 2 to 4 sides.",
      type: "array",
      minItems: 2,
      maxItems: 12,
      items: label("A box's name, two or three words. Plain text."),
    },
    arrows: {
      description:
        "The arrows; in a sequence at most 12, in the order they happen. A flow has at most 8 rows of at most 4 boxes, and at most 3 arrows that go back or skip a row (FEED-20).",
      type: "array",
      minItems: 2,
      maxItems: 16,
      items: {
        description: "An arrow from one box to another.",
        type: "object",
        required: ["from", "to"],
        properties: {
          from: label("The box it starts at, exactly as boxes has it."),
          to: label("The box it leads to, exactly as boxes has it."),
          text: label("What stands on it. Plain text. Every arrow of a sequence needs one."),
        },
        patternProperties: { "^x-": true },
        additionalProperties: false,
      },
    },
    hide: {
      description:
        "The labels the exercise asks for, names of boxes or texts on arrows, each with one right place (FEED-21). Without it, all boxes of a flow, or all texts of a sequence.",
      type: "array",
      minItems: 3,
      maxItems: 12,
      items: label("A label, exactly as it stands in the diagram."),
    },
    note: {
      description: "Anything worth knowing about the diagram. Markdown.",
      type: "string",
      minLength: 1,
      maxLength: 2000,
    },
  },
  required: ["title", "type", "boxes", "arrows"],
  skills: ["recall"],
  tested: ["title", "boxes", "arrows"],
  revisionContent: (item) => [
    item.kind,
    normalizeTerm(item.title),
    item.type,
    item.boxes.map(normalizeTerm),
    item.arrows.map(({ from, to, text }) => [from, to, text ?? ""].map(normalizeTerm)),
    (item.hide ?? []).map(normalizeTerm),
    normalizeBody(item.note ?? ""),
  ],
  content: ({ title, type, boxes, arrows, hide, note }) => ({
    title,
    type,
    boxes,
    arrows: arrows.map(({ from, to, text }) => ({
      from,
      to,
      ...(text === undefined ? {} : { text }),
    })),
    ...(hide === undefined ? {} : { hide }),
    ...(note === undefined ? {} : { note }),
  }),
};
