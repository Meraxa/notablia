// The lesson in the app: a few minutes of text, with exercises of the feed's
// other items along the way. A feed with lessons is a course.
// docs/architecture/feed-format.md, "Lesson", and courses.md.

import { markdownText } from "@/lib/markdown";
import { type ItemImage, itemImage } from "../files";
import type { AppKind } from "../kind";

/** A step this app shows (FEED-17): text to read, with a picture or without, or the practice of another item. */
export type LessonStep =
  { type: "text"; body: string; image: ItemImage | null } | { type: "practice"; item: string };

/** A text of a lesson, with its picture if it has one. */
export type LessonText = Omit<LessonStep & { type: "text" }, "type">;

/** A lesson's content as the app reads it: a missing unit is null, unknown steps are left out. */
export interface LessonContent {
  title: string;
  unit: string | null;
  steps: LessonStep[];
}

/**
 * What a lesson shows under its title: its unit, such as in Search
 * (SEARCH-11), and its text steps, such as in the changes view.
 */
export interface LessonShown {
  kind: "lesson";
  unit: string | null;
  texts: LessonText[];
}

function step(value: unknown): LessonStep | null {
  if (typeof value !== "object" || value === null) return null;
  const { type, body, item, image } = value as Record<string, unknown>;
  if (type === "text" && typeof body === "string") {
    return { type, body, image: itemImage(image) };
  }
  if (type === "practice" && typeof item === "string") return { type, item };
  // A step of a type this app doesn't know yet is left out (FEED-17).
  return null;
}

/** A lesson's text steps. */
function texts(steps: readonly LessonStep[]): LessonText[] {
  return steps.flatMap((s) => (s.type === "text" ? [{ body: s.body, image: s.image }] : []));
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
  files: ({ steps }) => ({
    sounds: [],
    pictures: steps.flatMap((s) => (s.type === "text" && s.image ? [s.image.sha256] : [])),
  }),
  headline: (content) => content.title,
  searchable: ({ title, unit, steps }) => ({
    name: title,
    text: [title, unit ?? "", ...texts(steps).map(({ body }) => markdownText(body))],
  }),
  shown: ({ unit, steps }) => ({ kind: "lesson", unit, texts: texts(steps) }),
};
