import { describe, expect, it } from "vitest";
import {
  CIRCLE,
  FLOW,
  HANDSHAKE,
  HIGHEST_FLOW,
  LONG_EXCHANGE,
  WIDEST_FLOW,
} from "@/components/note-content.sample";
import {
  BLANK,
  CROSS_ROOM,
  LEAST_WIDTH,
  layoutDiagram,
  linesOf,
  type Measure,
  type PlacedText,
} from "./diagram";

/** Each letter as wide as 0.6 of its height, about as in the app's font. */
const measure: Measure = (text, size) => text.length * size * 0.6;
const SAMPLES = { CIRCLE, FLOW, HANDSHAKE, HIGHEST_FLOW, LONG_EXCHANGE, WIDEST_FLOW };
const overlap = (a: PlacedText, b: PlacedText) =>
  Math.abs(a.x - b.x) < a.halfWidth + b.halfWidth - 1 &&
  Math.abs(a.y - b.y) < a.halfHeight + b.halfHeight - 1;

describe.each(Object.entries(SAMPLES))("DIA-1, DIA-3, DIA-4: %s", (_, { content }) => {
  it.each([LEAST_WIDTH, 460])("keeps everything apart and inside at %d pixels", (width) => {
    const layout = layoutDiagram(content, width, measure);
    expect(layout.width).toBe(width);
    const texts = layout.arrows.flatMap(({ text }) => (text ? [text] : []));
    expect(texts).toHaveLength(content.arrows.filter(({ text }) => text !== null).length);
    for (const { x, y, halfWidth, halfHeight } of texts) {
      expect(x - halfWidth).toBeGreaterThanOrEqual(-0.01);
      expect(x + halfWidth).toBeLessThanOrEqual(width + 0.01);
      expect(y - halfHeight).toBeGreaterThanOrEqual(0);
      expect(y + halfHeight).toBeLessThanOrEqual(layout.height);
    }
    for (const [at, text] of texts.entries()) {
      for (const other of texts.slice(at + 1)) expect(overlap(text, other)).toBe(false);
    }
    for (const box of layout.boxes) {
      expect(box.x).toBeGreaterThanOrEqual(-0.01);
      expect(box.x + box.width).toBeLessThanOrEqual(width + 0.01);
      expect(box.y + box.height).toBeLessThanOrEqual(layout.height);
      // Its lines stand inside it, and no arrow's text covers it.
      expect(box.text.halfWidth * 2 - 10).toBeLessThanOrEqual(box.width - 12);
      const around = { ...box.text, halfWidth: box.width / 2, halfHeight: box.height / 2 };
      for (const text of texts) expect(overlap(around, text)).toBe(false);
    }
  });
});

describe("DIA-3, DIA-8, DIA-11: a long text close to the edge", () => {
  const long = "appends every change it sees";
  // The first text stands highest on its line, so close to the last box of the row.
  const texts = [long, "a", "b", "c"];
  const fan = {
    ...FLOW.content,
    boxes: ["Client", "One", "Two", "Three", "Four", "Below"],
    arrows: texts.flatMap((text, at) => {
      const box = ["Four", "Three", "Two", "One"][at] ?? "";
      return [
        { number: 2 * at + 1, from: "Client", to: box, text: null },
        { number: 2 * at + 2, from: box, to: "Below", text },
      ];
    }),
  };

  it.each([LEAST_WIDTH, 460])(
    "moves inside with its cross at %d pixels, its empty place doesn't",
    (width) => {
      const drawn = layoutDiagram(fan, width, measure).arrows.find(
        ({ arrow }) => arrow.text === long,
      );
      const text = drawn?.text;
      if (!text) throw new Error("the text isn't drawn");
      expect(text.x + text.halfWidth + CROSS_ROOM).toBeLessThanOrEqual(width + 0.01);
      // The line's own x at the height of the text.
      const [x1 = 0, y1 = 0, x2 = 0, y2 = 0] = (drawn.path.match(/[\d.]+/g) ?? []).map(Number);
      const onLine = x1 + ((x2 - x1) * (text.y - y1)) / (y2 - y1);
      expect(text.x).toBeLessThan(onLine - BLANK.halfWidth);
      expect(Math.abs(text.blankX - onLine)).toBeLessThan(BLANK.halfWidth);
    },
  );
});

describe("DIA-1: the width", () => {
  it("is never less than what can be read", () => {
    expect(layoutDiagram(FLOW.content, 200, measure).width).toBe(LEAST_WIDTH);
  });
});

describe("DIA-2: a flow's rows", () => {
  it("stand below each other, with boxes of a row at one height", () => {
    const { boxes } = layoutDiagram(FLOW.content, 460, measure);
    const top = (name: string) => boxes.find((box) => box.name === name)?.y ?? Number.NaN;
    expect(top("App server 1")).toBe(top("App server 2"));
    const order = ["Browser", "CDN", "Reverse proxy", "App server 1", "Database"].map(top);
    expect(order).toEqual([...order].sort((a, b) => a - b));
    expect(new Set(order).size).toBe(5);
  });
});

describe("DIA-5: lines and sizes", () => {
  it("breaks between words, and a word that is too long with a hyphen", () => {
    expect(linesOf("only what it lacks", 60, 10, measure)).toEqual(["only what", "it lacks"]);
    expect(linesOf("Authorization", 48, 10, measure)).toEqual(["Authori-", "zation"]);
    // The accent stays with its letter.
    expect(linesOf("ee\u0301e\u0301e\u0301", 24, 10, measure).join("|")).not.toMatch(/\|\u0301/);
  });

  it("gives a row the largest size that breaks no word", () => {
    const sizeOf = (name: string) =>
      layoutDiagram(WIDEST_FLOW.content, 460, measure).boxes.find((box) => box.name === name)?.text
        .size;
    expect(sizeOf("Order placed")).toBe(15);
    expect(sizeOf("Newsletter")).toBeLessThan(15);
    expect(sizeOf("Payment")).toBe(sizeOf("Newsletter"));
  });
});
