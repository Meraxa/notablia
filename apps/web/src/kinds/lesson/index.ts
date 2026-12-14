// The lesson in the app: a few minutes of text, with exercises of the feed's
// other items along the way. A feed with lessons is a course.
// docs/architecture/feed-format.md, "Lesson", and courses.md.

import { markdownText } from "@/lib/markdown";
import type { AppKind } from "../kind";

/** A step this app shows (FEED-17): text to read, or the practice of another item. */
export type LessonStep = { type: "text"; body: string } | { type: "practice"; item: string };

/** A lesson's content as the app reads it: a missing unit is null, unknown steps are left out. */
export interface LessonContent {
  title: string;
  unit: string | null;
  steps: LessonStep[];
}

/**
 * What a lesson shows under its title: its unit, such as in Search
 * (SEARCH-11), and the text of its text steps, such as in the changes view.
 */
export interface LessonShown {
  kind: "lesson";
  unit: string | null;
  texts: string[];
}

function step(value: unknown): LessonStep | null {
  if (typeof value !== "object" || value === null) return null;
  const { type, body, item } = value as Record<string, unknown>;
  if (type === "text" && typeof body === "string") return { type, body };
  if (type === "practice" && typeof item === "string") return { type, item };
  // A step of a type this app doesn't know yet is left out (FEED-17).
  return null;
}

/** The text of a lesson's text steps. */
function texts(steps: readonly LessonStep[]): string[] {
  return steps.flatMap((s) => (s.type === "text" ? [s.body] : []));
}

export const lesson: AppKind<LessonContent, LessonShown> = {
  kind: "lesson",
  policies: ["study"],
  markdownFields: [],
  read({ title, unit, steps }) {
    if (typeof title !== "string" || !Array.isArray(steps)) return null;
    return {
      title,
      unit: typeof unit === "string" ? unit : null,
      steps: steps.flatMap((value) => step(value) ?? []),
    };
  },
  headline: (content) => content.title,
  searchable: ({ title, unit, steps }) => ({
    name: title,
    text: [title, unit ?? "", ...texts(steps).map(markdownText)],
  }),
  shown: ({ unit, steps }) => ({ kind: "lesson", unit, texts: texts(steps) }),
};
