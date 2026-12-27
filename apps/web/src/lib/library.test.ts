import { describe, expect, it } from "vitest";
import { countBySource, sortOf } from "./library";

describe("HOME-14: a source's sort", () => {
  it.each([
    ["course", { lesson: 1, concept: 40, vocab: 90 }],
    ["vocabulary", { vocab: 60, concept: 10 }],
    ["quotes", { quote: 12, concept: 3 }],
    ["notes", { concept: 5, command: 4, vocab: 8 }],
    ["notes", { concept: 2, vocab: 2 }],
    ["vocabulary", { vocab: 3, quote: 3 }],
    ["notes", {}],
  ] as const)("is %s for %o", (sort, kinds) => {
    expect(sortOf(kinds)).toBe(sort);
  });
});

it("HOME-8: counts cards by their source", () => {
  expect(countBySource(["a/x/recall", "b/y/z/produce", "a/x/understand"])).toEqual(
    new Map([
      ["a", 2],
      ["b", 1],
    ]),
  );
});
