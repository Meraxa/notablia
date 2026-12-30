import { describe, expect, it } from "vitest";
import { changedBy, NOTHING, placeOf, summary, toggled, withAll } from "./selection";
import { type BrowseRow, browseRows } from "./source-items";
import { wordRow } from "./source-items.sample";

const rows = browseRows(
  Array.from({ length: 6 }, (_, i) => wordRow(i)),
  new Map(),
).rows.map(
  (row, i): BrowseRow =>
    i === 1
      ? { ...row, state: "learning", startable: true }
      : i === 2
        ? { ...row, state: "known", marked: true, startable: true }
        : row,
);
const ids = ["a", "b", "c", "d", "e"];
const of = (...own: string[]) => new Set(own);

describe("SRC-42: selecting rows", () => {
  it("selects a row and takes it out", () => {
    const one = toggled(NOTHING, "b", ids, null);
    expect(one).toEqual(of("b"));
    expect(toggled(one, "b", ids, "b")).toEqual(NOTHING);
  });

  it("gives every row since the last one the same, in both directions", () => {
    expect(toggled(of("b"), "d", ids, "b")).toEqual(of("b", "c", "d"));
    expect(toggled(of("d"), "b", ids, "d")).toEqual(of("d", "b", "c"));
    // Taking out works over the same range, and leaves the others.
    expect(toggled(of("a", "b", "c", "d"), "d", ids, "b")).toEqual(of("a"));
  });

  it("goes by the rows shown now, and changes one row when the last isn't among them", () => {
    expect(toggled(of("b", "x"), "e", ["b", "e", "f"], "b")).toEqual(of("b", "x", "e"));
    expect(toggled(of("x"), "e", ["d", "e", "f"], "x")).toEqual(of("x", "e"));
  });
});

describe("SRC-43 to SRC-45: what is selected, and what an action changes", () => {
  const selected = of("word-0", "word-1", "word-2", "gone");

  it("counts the items there are, and those the filter hides", () => {
    const matches = rows.slice(1, 3);
    const own = summary(selected, rows, matches);
    expect(own).toMatchObject({ hidden: 1, all: true, marked: 1, startable: 2 });
    expect(own.rows).toHaveLength(3);
    expect(summary(selected, rows, rows).all).toBe(false);
  });

  it("adds every match to what is selected", () => {
    expect(withAll(of("word-0"), rows.slice(3))).toEqual(
      of("word-0", "word-3", "word-4", "word-5"),
    );
  });

  it("changes only the items an action can change", () => {
    const own = summary(selected, rows, rows).rows;
    const changed = (change: "mark" | "unmark" | "reset") =>
      changedBy(change, own).map(({ itemId }) => itemId);
    expect(changed("mark")).toEqual(["word-0", "word-1"]);
    expect(changed("unmark")).toEqual(["word-2"]);
    expect(changed("reset")).toEqual(["word-1", "word-2"]);
  });
});

it("SRC-46: the focus goes to the row that took the place of one that left", () => {
  expect(placeOf("b", ids, ids)).toBe("b");
  expect(placeOf("b", ids, ["a", "d", "e"])).toBe("d");
  expect(placeOf("d", ids, ["a", "b"])).toBe("b");
  expect(placeOf("b", ids, [])).toBeNull();
});
