import { describe, expect, it } from "vitest";
import { shuffled, timesDrawn, wayToPractise } from "../src/index.ts";

const WAYS = ["flip", "order", "match"] as const;

describe("EX-9: whose turn it is among the parts", () => {
  it("counts the earlier draws of the same exercise", () => {
    const draws = Array.from({ length: 40 }, (_, ratings) => wayToPractise("a", ratings, WAYS));
    for (const way of WAYS) {
      const turns = draws.flatMap((drawn, ratings) =>
        drawn === way ? [timesDrawn("a", ratings, WAYS, way)] : [],
      );
      expect(turns.length).toBeGreaterThan(5);
      expect(turns).toEqual(turns.map((_, turn) => turn));
    }
  });
});

describe("EX-10, EX-11: the drawn order", () => {
  it("holds every item once, the same for the same seed and another for another", () => {
    const items = [0, 1, 2, 3, 4];
    const orders = Array.from({ length: 50 }, (_, i) => shuffled(`seed ${i}`, items));
    for (const order of orders) expect([...order].sort()).toEqual(items);
    expect(shuffled("seed 0", items)).toEqual(orders[0]);
    expect(new Set(orders.map(String)).size).toBeGreaterThan(20);
    // Each item comes first now and then.
    expect(new Set(orders.map(([first]) => first)).size).toBe(5);
  });
});
