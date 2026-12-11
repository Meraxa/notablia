import { describe, expect, it } from "vitest";
import { markdownText } from "./markdown";

describe("SEARCH-3: a body's plain text", () => {
  it("drops the syntax and keeps words whole", () => {
    expect(markdownText("**git**hub, *undo* and `git reset --soft`")).toBe(
      "github, undo and git reset --soft",
    );
  });

  it("separates a table's cells, a list's items and paragraphs", () => {
    expect(
      markdownText("| Rating | Key |\n| --- | --- |\n| Again | 1 |\n\n- one\n- two\n\nEnd."),
    ).toBe("Rating Key Again 1 one two End.");
  });

  it("keeps a link's text and an image's description, not their addresses", () => {
    expect(
      markdownText("[Ratings](https://example.com/r) ![a diagram](https://example.com/d.png)"),
    ).toBe("Ratings a diagram");
  });
});
