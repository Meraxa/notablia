import { describe, expect, it } from "vitest";
import type { ComparisonShown } from "./comparison";
import type { DiagramShown } from "./diagram";
import type { ListShown } from "./list";
import { askFor } from "./parts";

const list = (count: number): ListShown => ({
  kind: "list",
  ordered: true,
  entries: Array.from({ length: count }, (_, i) => ({ text: `Entry ${i}`, detail: `Detail ${i}` })),
  note: null,
});
const comparison = (...counts: number[]): ComparisonShown => ({
  kind: "comparison",
  sides: counts.map((_, side) => `Side ${side}`),
  // One side after the other, as an author may well write them.
  statements: counts.flatMap((count, side) =>
    Array.from({ length: count }, (_, i) => ({ text: `${side}-${i}`, side: `Side ${side}` })),
  ),
  note: null,
});
const parts = (content: ListShown | ComparisonShown) => {
  const { parts } = askFor(content, "match", 0, "seed");
  return Array.from({ length: parts }, (_, turn) => askFor(content, "match", turn, "seed").places);
};

describe("EX-9: the parts of a long list or comparison", () => {
  it("splits a list in its order into parts of nearly the same size, at most 5", () => {
    expect(parts(list(5))).toEqual([[0, 1, 2, 3, 4]]);
    expect(parts(list(6))).toEqual([
      [0, 1, 2],
      [3, 4, 5],
    ]);
    expect(parts(list(11)).map((places) => places.length)).toEqual([4, 4, 3]);
    for (let count = 3; count <= 20; count++) {
      const all = parts(list(count));
      expect(all.flat()).toEqual(Array.from({ length: count }, (_, i) => i));
      expect(Math.max(...all.map((places) => places.length))).toBeLessThanOrEqual(5);
      expect(Math.min(...all.map((places) => places.length))).toBeGreaterThanOrEqual(3);
    }
  });

  it("gives every part of a comparison some of each side", () => {
    for (const counts of [
      [6, 6],
      [10, 2],
      [2, 5],
      [4, 4, 4],
      [8, 2, 2],
      [3, 5],
      [2, 2],
    ]) {
      const content = comparison(...counts);
      const all = parts(content);
      expect(all.flat().sort((a, b) => a - b)).toEqual(content.statements.map((_, i) => i));
      const sizes = all.map((places) => places.length);
      expect(Math.max(...sizes) - Math.min(...sizes)).toBeLessThanOrEqual(1);
      for (const places of all) {
        expect(places.length).toBeLessThanOrEqual(6);
        const sides = new Set(places.map((place) => content.statements[place]?.side));
        expect(sides.size, `${counts}`).toBe(counts.length);
      }
    }
  });

  it("asks for the parts in turn", () => {
    const turns = [0, 1, 2, 3].map((turn) => askFor(list(10), "order", turn, "seed"));
    expect(turns.map(({ part, parts }) => [part, parts])).toEqual([
      [1, 2],
      [2, 2],
      [1, 2],
      [2, 2],
    ]);
  });
});

describe("EX-10: the order a list shows in", () => {
  it("is never the right one", () => {
    for (let seed = 0; seed < 200; seed++) {
      const { places, drawn } = askFor(list(3), "order", 0, `seed ${seed}`);
      expect(drawn).not.toEqual(places);
      expect([...drawn].sort()).toEqual(places);
    }
  });
});

describe("DIA-7: the parts of a diagram", () => {
  const diagram = (count: number): DiagramShown => ({
    kind: "diagram",
    type: "flow",
    boxes: [],
    arrows: [],
    asked: Array.from({ length: count }, (_, at) => `Box ${at}`),
    note: null,
  });

  it("have at most 5 labels each, in the feed's order, and take turns", () => {
    const places = (turn: number) => askFor(diagram(12), "fill", turn, "seed").places;
    expect([0, 1, 2, 3].map(places)).toEqual([
      [0, 1, 2, 3],
      [4, 5, 6, 7],
      [8, 9, 10, 11],
      [0, 1, 2, 3],
    ]);
    expect(askFor(diagram(5), "fill", 1, "seed")).toMatchObject({ part: 1, parts: 1 });
  });
});
