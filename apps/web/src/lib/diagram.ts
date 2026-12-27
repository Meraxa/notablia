// Where everything in a diagram stands (docs/architecture/diagrams.md, DIA-1
// to DIA-5). SVG doesn't wrap texts, so their lines are worked out here, with
// a `measure` from the browser. Lengths are in pixels at the browser's usual
// text size; the drawing grows with it.

import { flowRows } from "@notablia/feed/diagram";
import type { DiagramArrow, DiagramShown } from "@/kinds/diagram";

/** The width of a text on one line, drawn at a size, both in pixels. */
export type Measure = (text: string, size: number) => number;

/** Lines of text around a point. */
export interface PlacedText {
  x: number;
  y: number;
  /** Half of what it takes on each side, with some room, so it can stand on a line. */
  halfWidth: number;
  halfHeight: number;
  lines: readonly string[];
  size: number;
}

export interface PlacedBox {
  name: string;
  x: number;
  y: number;
  width: number;
  height: number;
  text: PlacedText;
}

/** `blankX` is the middle of the text's empty place, which stands on the line (DIA-8). */
export type PlacedArrowText = PlacedText & { blankX: number };

export interface PlacedArrow {
  arrow: DiagramArrow;
  /** An SVG path whose end is the arrow's head. */
  path: string;
  text: PlacedArrowText | null;
}

export interface DiagramLayout {
  width: number;
  height: number;
  boxes: readonly PlacedBox[];
  arrows: readonly PlacedArrow[];
  /** The line below each side of a sequence (DIA-4). */
  lifelines: readonly { x: number; from: number; to: number }[];
}

/** DIA-1: a narrower place scrolls the drawing sideways. */
export const LEAST_WIDTH = 352;
export const LINE_HEIGHT = 19;
/** A hidden text on an arrow: always as large, so it says nothing about the text (DIA-8). */
export const BLANK = { halfWidth: 24, halfHeight: 11 };
/** The room for the cross on the right of a text on an arrow (DIA-11). */
export const CROSS_ROOM = 9;

const BOX_SIZES = [15, 14, 13, 12] as const;
const SMALLEST = 12;
const ARROW_SIZE = 13;
const WIDEST_BOX = 210;
const WIDEST_TEXT = 190;
const LEAST_TEXT = 150;
const BOX_GAP = 12;
/** Above the first box and below the last: the marked one's border, also on half a pixel. */
const EDGE = 2;
/** The room inside a box, on both sides together. */
const BOX_PADDING = 12;
/** The width each arrow beside the boxes takes (DIA-3). */
const LANE = 14;

/** A text broken between words, and a word that is too long with a hyphen (DIA-5). */
export function linesOf(text: string, width: number, size: number, measure: Measure): string[] {
  const fits = (line: string) => measure(line, size) <= width;
  const lines: string[] = [];
  for (const word of text.split(" ")) {
    const last = lines.at(-1);
    if (last !== undefined && fits(`${last} ${word}`)) {
      lines[lines.length - 1] = `${last} ${word}`;
      continue;
    }
    // By character as people see it, so no letter is torn from its accent.
    let rest = [...new Intl.Segmenter().segment(word)].map(({ segment }) => segment);
    while (rest.length > 1 && !fits(rest.join(""))) {
      let end = rest.length - 1;
      while (end > 1 && !fits(`${rest.slice(0, end).join("")}-`)) end--;
      lines.push(`${rest.slice(0, end).join("")}-`);
      rest = rest.slice(end);
    }
    lines.push(rest.join(""));
  }
  return lines;
}

/** The largest size in which no word of a row's boxes has to be broken (DIA-5). */
function sizeFor(names: readonly string[], width: number, measure: Measure): number {
  const words = names.flatMap((name) => name.split(" "));
  return BOX_SIZES.find((size) => words.every((word) => measure(word, size) <= width)) ?? SMALLEST;
}

function placeText(
  lines: readonly string[],
  size: number,
  x: number,
  y: number,
  measure: Measure,
): PlacedText {
  const widest = Math.max(...lines.map((line) => measure(line, size)));
  const halfHeight = (lines.length * LINE_HEIGHT) / 2;
  return { x, y, halfWidth: widest / 2 + 5, halfHeight, lines, size };
}

/** Moves `x` until what is `half` as wide on each side fits between 0 and `width`. */
const inside = (x: number, half: number, width: number) =>
  Math.min(Math.max(x, half), Math.max(width - half, half));

/** An arrow's text at `text.x` on its line, moved inside the drawing with its cross. */
function insideArrow(text: PlacedText, width: number): PlacedArrowText {
  const x = Math.min(
    inside(text.x, text.halfWidth, width),
    Math.max(width - text.halfWidth - CROSS_ROOM, text.halfWidth),
  );
  // Not moved with the text, whose length it would tell.
  return { ...text, x, blankX: inside(text.x, BLANK.halfWidth, width) };
}

/** DIA-2, DIA-3: rows of boxes, and arrows from one to the next or beside them. */
function layoutFlow({ boxes, arrows }: DiagramShown, width: number, measure: Measure) {
  const { rows, beside } = flowRows({
    boxes: [...boxes],
    arrows: arrows.map(({ from, to }) => ({ from, to })),
  });
  const rowOf = new Map(rows.flatMap((names, row) => names.map((name) => [name, row] as const)));
  const rowOfBox = (name: string) => rowOf.get(name) ?? 0;
  const lanes = [...beside];
  const inner = width - (lanes.length > 0 ? lanes.length * LANE + 6 : 0);

  const heights = rows.map(() => 0);
  const placed = new Map<string, PlacedBox>();
  for (const [row, names] of rows.entries()) {
    const boxWidth = Math.min(WIDEST_BOX, (inner - (names.length - 1) * BOX_GAP) / names.length);
    const size = sizeFor(names, boxWidth - BOX_PADDING, measure);
    for (const [index, name] of names.entries()) {
      const lines = linesOf(name, boxWidth - BOX_PADDING, size, measure);
      const x = (inner / names.length) * (index + 0.5);
      heights[row] = Math.max(heights[row] ?? 0, lines.length * LINE_HEIGHT + 18);
      const text = placeText(lines, size, x, 0, measure);
      placed.set(name, { name, x: x - boxWidth / 2, y: 0, width: boxWidth, height: 0, text });
    }
  }

  // What stands in the gap above each row, and below the last one: each text
  // and each turn of an arrow beside the boxes at a height of its own (DIA-3).
  type Entry = { at: number; end: "down" | "out" | "in"; lines: string[] | null; y: number };
  const gaps: Entry[][] = Array.from({ length: rows.length + 1 }, () => []);
  for (const [at, { from, to, text }] of arrows.entries()) {
    const lines =
      text === null ? null : linesOf(text, Math.min(WIDEST_TEXT, inner), ARROW_SIZE, measure);
    if (beside.has(at)) {
      gaps[rowOfBox(from) + 1]?.push({ at, end: "out", lines, y: 0 });
      gaps[rowOfBox(to)]?.push({ at, end: "in", lines: null, y: 0 });
    } else gaps[rowOfBox(to)]?.push({ at, end: "down", lines, y: 0 });
  }
  let y = EDGE;
  for (const [row, gap] of gaps.entries()) {
    const top = y;
    if (gap.length > 0) y += 12;
    for (const entry of gap) {
      const height = entry.lines
        ? entry.lines.length * LINE_HEIGHT + 4
        : entry.end === "down"
          ? 0
          : 10;
      entry.y = y + height / 2;
      y += height;
    }
    if (gap.length > 0) y = Math.max(y + 14, top + 34);
    const height = heights[row];
    if (height === undefined) continue;
    for (const name of rows[row] ?? []) {
      const box = placed.get(name);
      if (box) placed.set(name, { ...box, y, height, text: { ...box.text, y: y + height / 2 } });
    }
    y += height;
  }

  // Arrows that share a box leave and arrive side by side, in the order of what they lead to.
  const centre = (name: string) => placed.get(name)?.text.x ?? 0;
  const portOf = (at: number, end: "from" | "to") => {
    const box = arrows[at]?.[end] ?? "";
    const other = (index: number) =>
      beside.has(index) ? width : centre(arrows[index]?.[end === "from" ? "to" : "from"] ?? "");
    const sharing = arrows
      .flatMap((arrow, index) => (arrow[end] === box ? [index] : []))
      .sort((a, b) => other(a) - other(b));
    const share = (sharing.indexOf(at) + 1) / (sharing.length + 1) - 0.5;
    return centre(box) + (placed.get(box)?.width ?? 0) * 0.7 * share;
  };
  const entryOf = (at: number, end: Entry["end"]) =>
    gaps.flat().find((entry) => entry.at === at && entry.end === end);
  const drawn = arrows.map((arrow, at): PlacedArrow => {
    const from = placed.get(arrow.from);
    const to = placed.get(arrow.to);
    const [x1, x2] = [portOf(at, "from"), portOf(at, "to")];
    const [y1, y2] = [(from?.y ?? 0) + (from?.height ?? 0), to?.y ?? 0];
    const out = entryOf(at, beside.has(at) ? "out" : "down");
    const height = out?.y ?? 0;
    let x: number;
    let path: string;
    if (beside.has(at)) {
      const lane = inner + 6 + LANE * (lanes.indexOf(at) + 0.5);
      path = `M${x1} ${y1}V${height}H${lane}V${entryOf(at, "in")?.y ?? 0}H${x2}V${y2 - 1}`;
      x = (x1 + lane) / 2;
    } else {
      path = `M${x1} ${y1}L${x2} ${y2 - 1}`;
      x = x1 + ((x2 - x1) * (height - y1)) / (y2 - y1);
    }
    if (!out?.lines) return { arrow, path, text: null };
    const text = placeText(out.lines, ARROW_SIZE, x, height, measure);
    return { arrow, path, text: insideArrow(text, inner) };
  });
  return { height: y + EDGE, boxes: [...placed.values()], arrows: drawn, lifelines: [] };
}

/** DIA-4: the sides next to each other, and their messages one below the other. */
function layoutSequence({ boxes, arrows }: DiagramShown, width: number, measure: Measure) {
  const column = width / boxes.length;
  const boxWidth = column - 8;
  const size = sizeFor(boxes, boxWidth - BOX_PADDING, measure);
  const heads = boxes.map((name) => linesOf(name, boxWidth - BOX_PADDING, size, measure));
  const height = Math.max(...heads.map((lines) => lines.length)) * LINE_HEIGHT + 16;
  const middleOf = (name: string) => column * (boxes.indexOf(name) + 0.5);
  let y = height + 11;
  const drawn = arrows.map((arrow): PlacedArrow => {
    const [from, to] = [middleOf(arrow.from), middleOf(arrow.to)];
    const lines = linesOf(
      arrow.text ?? "",
      Math.min(Math.max(Math.abs(from - to) - 16, LEAST_TEXT), width),
      ARROW_SIZE,
      measure,
    );
    const room = Math.max(lines.length * LINE_HEIGHT, 2 * BLANK.halfHeight);
    const text = placeText(lines, ARROW_SIZE, (from + to) / 2, y + room / 2, measure);
    y += room + 5;
    const path = `M${from} ${y}H${to + (from < to ? -2 : 2)}`;
    y += 12;
    return { arrow, path, text: insideArrow(text, width) };
  });
  const placed = boxes.map((name, index): PlacedBox => {
    const x = middleOf(name);
    const text = placeText(heads[index] ?? [""], size, x, 1 + height / 2, measure);
    return { name, x: x - boxWidth / 2, y: 1, width: boxWidth, height, text };
  });
  return {
    height: y + 1,
    boxes: placed,
    arrows: drawn,
    lifelines: boxes.map((name) => ({ x: middleOf(name), from: height + 1, to: y })),
  };
}

/** The diagram laid out for a width, at least `LEAST_WIDTH`. */
export function layoutDiagram(
  diagram: DiagramShown,
  available: number,
  measure: Measure,
): DiagramLayout {
  const width = Math.max(available, LEAST_WIDTH);
  const layout =
    diagram.type === "flow"
      ? layoutFlow(diagram, width, measure)
      : layoutSequence(diagram, width, measure);
  return { width, ...layout };
}
