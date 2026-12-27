// The layout of a diagram, worked out once for the feed's check and the app's
// drawing, and the labels its exercise asks for.
// docs/architecture/diagrams.md
import type { DiagramContent } from "./kinds/diagram.ts";
import { normalizeTerm } from "./normalize.ts";

/** The diagram with every label normalized, as its labels are compared (FEED-19) and shown. */
export function withNormalizedLabels<Content extends DiagramContent>(diagram: Content): Content {
  const { boxes, arrows, hide } = diagram;
  return {
    ...diagram,
    boxes: boxes.map(normalizeTerm),
    arrows: arrows.map(({ from, to, text }) => ({
      from: normalizeTerm(from),
      to: normalizeTerm(to),
      ...(text === undefined ? {} : { text: normalizeTerm(text) }),
    })),
    ...(hide === undefined ? {} : { hide: hide.map(normalizeTerm) }),
  };
}

/** Where a flow's boxes stand (DIA-2). */
export interface FlowRows {
  /** The boxes of each row, in the order of `boxes`. */
  rows: string[][];
  /** The arrows, by their place in `arrows`, that go back or skip a row and so run beside the boxes (DIA-3). */
  beside: Set<number>;
}

/** The row of every box of a flow and the arrows that run beside them (DIA-2, DIA-3). */
export function flowRows({ boxes, arrows }: Pick<DiagramContent, "boxes" | "arrows">): FlowRows {
  // The arrows that close a circle: they lead to a box on the way to their own.
  const back = new Set<number>();
  const state = new Map<string, "on the way" | "done">();
  const follow = (box: string) => {
    state.set(box, "on the way");
    for (const [at, { from, to }] of arrows.entries()) {
      if (from !== box) continue;
      if (state.get(to) === "on the way") back.add(at);
      else if (!state.has(to)) follow(to);
    }
    state.set(box, "done");
  };
  const starts = boxes.filter((box) => arrows.every(({ to }) => to !== box));
  for (const box of [...starts, ...boxes]) if (!state.has(box)) follow(box);

  // One row below the lowest box with an arrow to it. Without the arrows that
  // go back, no way is longer than the number of boxes.
  const row = new Map(boxes.map((box) => [box, 0]));
  const rowOf = (box: string) => row.get(box) ?? 0;
  for (const _ of boxes) {
    for (const [at, { from, to }] of arrows.entries()) {
      if (!back.has(at)) row.set(to, Math.max(rowOf(to), rowOf(from) + 1));
    }
  }
  const rows = Array.from({ length: Math.max(...row.values()) + 1 }, (_, index) =>
    boxes.filter((box) => rowOf(box) === index),
  );
  const beside = new Set(
    arrows.flatMap(({ from, to }, at) => (rowOf(to) - rowOf(from) === 1 ? [] : [at])),
  );
  return { rows, beside };
}

/**
 * The labels the exercise asks for (DIA-7): `hide` or, without it, all boxes
 * of a flow and all texts of a sequence; boxes first and then arrows, in the
 * feed's order.
 */
export function askedLabels({ type, boxes, arrows, hide }: DiagramContent): string[] {
  const texts = arrows.flatMap(({ text }) => (text === undefined ? [] : [text]));
  if (!hide) return type === "flow" ? [...boxes] : texts;
  return [...boxes, ...texts].filter((label) => hide.includes(label));
}
