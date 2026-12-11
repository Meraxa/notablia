import { describe, expect, it } from "vitest";
import { markdownText } from "./markdown";
import { wordsOf } from "./search";

const words = (body: string) => wordsOf(markdownText(body));

describe("SEARCH-3: a body's words", () => {
  it("drops the syntax and keeps words whole", () => {
    expect(words("**git**hub, *undo* and `git reset --soft`")).toEqual([
      "github",
      "undo",
      "and",
      "git",
      "reset",
      "soft",
    ]);
  });

  it("separates a table's cells, a list's items and paragraphs", () => {
    expect(words("| Rating | Key |\n| --- | --- |\n| Again | 1 |\n\n- one\n- two\n\nEnd.")).toEqual(
      ["rating", "key", "again", "1", "one", "two", "end"],
    );
  });

  it("keeps a link's text and an image's description, not their addresses", () => {
    expect(
      words(
        "[Ratings](https://example.com/r) ![a diagram](https://example.com/d.png) [FSRS][f] <https://example.org/x>\n\n[f]: https://example.net/fsrs",
      ),
    ).toEqual(["ratings", "a", "diagram", "fsrs"]);
  });
});
