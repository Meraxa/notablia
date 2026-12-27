// The diagram in the app: boxes, the arrows between them, and the labels its
// exercise asks for.
// docs/architecture/diagrams.md and search.md.

import type { DiagramContent as FeedDiagram } from "@notablia/feed";
import { askedLabels, withNormalizedLabels } from "@notablia/feed/diagram";
import { markdownText } from "@/lib/markdown";
import type { AppKind } from "../kind";
import { objects, text, texts } from "../read";

export interface DiagramArrow {
  /** Its place among the arrows, from 1 on, which names it in words (DIA-12). */
  number: number;
  from: string;
  to: string;
  text: string | null;
}

/** What a diagram shows under its title: the drawing, and its note. */
export interface DiagramShown {
  kind: "diagram";
  type: "flow" | "sequence";
  boxes: readonly string[];
  arrows: readonly DiagramArrow[];
  /** The labels the exercise asks for, in the feed's order (DIA-7). */
  asked: readonly string[];
  note: string | null;
}

export interface DiagramContent extends DiagramShown {
  title: string;
}

/** The arrows of a diagram's `arrows` field. */
export const diagramArrows = (value: unknown): DiagramArrow[] =>
  objects(value).flatMap(({ from, to, text: on }, index) =>
    typeof from === "string" && typeof to === "string"
      ? [{ number: index + 1, from, to, text: text(on) }]
      : [],
  );

export const diagram: AppKind<DiagramContent, DiagramShown> = {
  kind: "diagram",
  policies: ["memorize", "reference"],
  markdownFields: ["note"],
  read({ title, type, boxes, arrows, hide, note }) {
    if (typeof title !== "string" || (type !== "flow" && type !== "sequence")) return null;
    if (!Array.isArray(boxes) || !Array.isArray(arrows)) return null;
    const feed: FeedDiagram = withNormalizedLabels({
      title,
      type,
      boxes: [...texts(boxes)],
      arrows: diagramArrows(arrows).map(({ from, to, text }) => ({
        from,
        to,
        ...(text === null ? {} : { text }),
      })),
      ...(Array.isArray(hide) ? { hide: [...texts(hide)] } : {}),
    });
    return {
      kind: "diagram",
      title,
      type,
      boxes: feed.boxes,
      arrows: diagramArrows(feed.arrows),
      asked: askedLabels(feed),
      note: text(note),
    };
  },
  headline: ({ title }) => title,
  searchable: ({ title, boxes, arrows, note }) => ({
    name: title,
    text: [
      title,
      ...boxes,
      ...arrows.flatMap(({ text }) => (text === null ? [] : [text])),
      ...(note ? [markdownText(note)] : []),
    ],
  }),
  shown: ({ title: _, ...shown }) => shown,
};
