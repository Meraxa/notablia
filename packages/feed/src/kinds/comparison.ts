// The comparison: things that are easily mixed up, with statements that are
// true for one of them.
// docs/architecture/feed-format.md, "Comparison"; docs/architecture/exercises.md
import { normalizeBody, normalizeTerm } from "../normalize.ts";
import type { Kind } from "./kind.ts";

export interface Statement {
  text: string;
  /** The side it is true for, as `sides` has it (FEED-18). */
  side: string;
}

export interface ComparisonContent {
  title: string;
  sides: string[];
  statements: Statement[];
  note?: string;
}

export interface ComparisonItem extends ComparisonContent {
  id: string;
  kind: "comparison";
  policy: "memorize" | "reference";
  url?: string;
  revision: string;
}

export const comparison: Kind<{ kind: "comparison" } & ComparisonContent> = {
  kind: "comparison",
  description:
    "Two or three things that are easily mixed up, such as an entity and a value object, with statements that are true for exactly one of them. The user decides for each statement which side it is true for.",
  policies: ["memorize", "reference"],
  fields: {
    title: {
      description: "What is compared, the front of its card. Plain text.",
      type: "string",
      minLength: 1,
      maxLength: 200,
    },
    sides: {
      description: "The names of the two or three things. Plain text.",
      type: "array",
      minItems: 2,
      maxItems: 3,
      items: { description: "A side's name.", type: "string", minLength: 1, maxLength: 60 },
    },
    statements: {
      description:
        "Properties and examples, each true for exactly one side: at least two for every side (FEED-18).",
      type: "array",
      minItems: 4,
      maxItems: 12,
      items: {
        description: "A statement.",
        type: "object",
        required: ["text", "side"],
        properties: {
          text: {
            description:
              "The statement, true for exactly one side and without naming it. Plain text.",
            type: "string",
            minLength: 1,
            maxLength: 200,
          },
          side: {
            description: "The side it is true for, exactly as sides has it.",
            type: "string",
            minLength: 1,
            maxLength: 60,
          },
        },
        patternProperties: { "^x-": true },
        additionalProperties: false,
      },
    },
    note: {
      description: "Anything worth knowing about the difference. Markdown.",
      type: "string",
      minLength: 1,
      maxLength: 2000,
    },
  },
  required: ["title", "sides", "statements"],
  skills: ["recall"],
  tested: ["title", "sides", "statements"],
  revisionContent: (item) => [
    item.kind,
    normalizeTerm(item.title),
    item.sides.map(normalizeTerm),
    item.statements.map(({ text, side }) => [normalizeTerm(text), normalizeTerm(side)]),
    normalizeBody(item.note ?? ""),
  ],
  content: ({ title, sides, statements, note }) => ({
    title,
    sides,
    statements: statements.map(({ text, side }) => ({ text, side })),
    ...(note === undefined ? {} : { note }),
  }),
};
