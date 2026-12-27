// The lesson: a few minutes of text, with exercises of the feed's other items
// along the way. A feed with lessons is a course.
// docs/architecture/feed-format.md, "Lesson"; docs/architecture/courses.md
import { ifThen } from "../json-schema.ts";
import { type ImageObject, isMediaObject, storedMedia, usedFiles } from "../media.ts";
import { normalizeBody, normalizeTerm } from "../normalize.ts";
import type { Kind } from "./kind.ts";

/** A step of text to read, with a picture beside it if it has one. */
export interface TextStep {
  type: "text";
  body: string;
  image?: ImageObject;
}

/** A step that practises another item of the same feed (FEED-16). */
export interface PracticeStep {
  type: "practice";
  item: string;
}

/** A step of a type this version doesn't know yet: only its type is checked (FEED-17). */
export interface OtherStep {
  type: string;
  [field: string]: unknown;
}

export type LessonStep = TextStep | PracticeStep | OtherStep;

/** The step types this version knows (FEED-17). */
export const STEP_TYPES: readonly string[] = ["text", "practice"];

export interface LessonContent {
  title: string;
  unit?: string;
  steps: LessonStep[];
}

export interface LessonItem extends LessonContent {
  id: string;
  kind: "lesson";
  policy: "study";
  url?: string;
  revision: string;
}

export function isTextStep(step: LessonStep): step is TextStep {
  return step.type === "text";
}

export function isPracticeStep(step: LessonStep): step is PracticeStep {
  return step.type === "practice";
}

const X_FIELDS = { "^x-": true };

/** A step's own schema, once its type is known: the field it needs, and those it can have. */
function stepSchema(
  type: string,
  field: string,
  schema: Record<string, unknown>,
  optional: Record<string, unknown> = {},
) {
  return ifThen(
    { type: "object", required: ["type"], properties: { type: { const: type } } },
    {
      type: "object",
      required: ["type", field],
      properties: { type: { const: type }, [field]: schema, ...optional },
      patternProperties: X_FIELDS,
      additionalProperties: false,
    },
  );
}

/**
 * Every step is fingerprinted the same way, whatever its type: its fields
 * sorted by name, without `x-` fields, with every text normalized like a
 * body, and a media object without its `src` (MEDIA-5). A step of a type
 * learned later so keeps its revision (FEED-17).
 */
function stepContent(value: unknown): unknown {
  if (typeof value === "string") return normalizeBody(value);
  if (Array.isArray(value)) return value.map(stepContent);
  if (typeof value === "object" && value !== null) {
    const media = isMediaObject(value);
    return Object.keys(value)
      .filter((key) => !key.startsWith("x-") && !(media && key === "src"))
      .sort()
      .map((key) => [key, stepContent((value as Record<string, unknown>)[key])]);
  }
  return value;
}

/**
 * A step as the backend stores it: without `x-` fields, and with the names its
 * files have in notablia (KIND-3, MEDIA-5).
 */
function storedStep(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(storedStep);
  if (typeof value === "object" && value !== null) {
    const stored = Object.fromEntries(
      Object.entries(value).flatMap(([key, field]) =>
        key.startsWith("x-") ? [] : [[key, storedStep(field)]],
      ),
    );
    return isMediaObject(value) ? { ...stored, ...storedMedia(value) } : stored;
  }
  return value;
}

export const lesson: Kind<{ kind: "lesson" } & LessonContent> = {
  kind: "lesson",
  description:
    "A lesson of a course: a few minutes of text, with exercises of the feed's other items along the way. Lessons are learned in the order of the feed's items, and an item a lesson practises waits for that lesson before it is learned.",
  policies: ["study"],
  fields: {
    title: {
      description: "The lesson's title. Plain text.",
      type: "string",
      minLength: 1,
      maxLength: 200,
    },
    unit: {
      description:
        'The unit the lesson belongs to, such as "Life" or "Works". Consecutive lessons with the same unit form a group. Plain text.',
      type: "string",
      minLength: 1,
      maxLength: 100,
    },
    steps: {
      description: "The lesson's steps, shown one at a time.",
      type: "array",
      minItems: 1,
      maxItems: 50,
      items: {
        description:
          "A step: text to read, or the practice of another item of the same feed. A step of a type notablia doesn't know yet is left out of the lesson (FEED-17).",
        type: "object",
        required: ["type"],
        properties: {
          type: {
            description: "What the step is: text or practice.",
            type: "string",
            minLength: 1,
          },
        },
        allOf: [
          stepSchema(
            "text",
            "body",
            {
              description: "The text to read. Markdown.",
              type: "string",
              minLength: 1,
              maxLength: 10000,
            },
            {
              image: {
                description:
                  "A picture shown beside the text. Its file comes with an upload; leave it out of a file the user adds in the app and of what an agent writes through the MCP server.",
                $ref: "#/$defs/image",
              },
            },
          ),
          stepSchema("practice", "item", {
            description:
              "The ID of the item the step practises: an item of the same feed that is memorized or resurfaces, and that no other step practises (FEED-16).",
            $ref: "#/$defs/id",
          }),
        ],
      },
    },
  },
  required: ["title", "steps"],
  skills: ["study"],
  tested: ["title", "steps"],
  revisionContent: (item) => [
    item.kind,
    normalizeTerm(item.title),
    normalizeTerm(item.unit ?? ""),
    item.steps.map(stepContent),
  ],
  files: ({ steps }) =>
    steps.flatMap((step, index) =>
      isTextStep(step) ? usedFiles({ [`steps[${index}].image`]: step.image }) : [],
    ),
  content: ({ title, unit, steps }) => ({
    title,
    ...(unit === undefined ? {} : { unit }),
    steps: steps.map(storedStep),
  }),
};
