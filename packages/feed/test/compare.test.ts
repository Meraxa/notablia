import { describe, expect, it } from "vitest";
import {
  BIG_CHANGE_BELOW,
  type ChangedItem,
  compareVersions,
  isBigChange,
  isSilent,
  KINDS,
  testedWords,
  type VersionItem,
  wordSimilarity,
} from "../src/index.ts";

function concept(
  id: string,
  term: string,
  body: string,
  extra: Partial<VersionItem> = {},
): VersionItem {
  return {
    id,
    kind: "concept",
    policy: "memorize",
    revision: `sha256:${id}:${term}:${body}`,
    content: { term, body },
    ...extra,
  };
}

function quote(id: string, text: string, work: Record<string, string>, note?: string): VersionItem {
  return {
    id,
    kind: "quote",
    policy: "resurface",
    revision: `sha256:${id}:${text}:${JSON.stringify(work)}:${note ?? ""}`,
    content: { text, work, ...(note === undefined ? {} : { note }) },
  };
}

function changed(before: VersionItem, after: VersionItem): ChangedItem {
  const [change] = compareVersions([before], [after]).changed;
  if (!change) throw new Error("not changed");
  return change;
}

describe("KIND-9: each kind names its tested fields", () => {
  it("names at least one tested field for a kind with a skill, among its content fields", () => {
    for (const kind of KINDS) {
      if (kind.skills.length > 0) expect(kind.tested.length, kind.kind).toBeGreaterThan(0);
      for (const field of kind.tested) expect(Object.keys(kind.fields), kind.kind).toContain(field);
    }
  });

  it("tests a concept's term and body, and a quote's text", () => {
    expect(KINDS.find((kind) => kind.kind === "concept")?.tested).toEqual(["term", "body"]);
    expect(KINDS.find((kind) => kind.kind === "quote")?.tested).toEqual(["text"]);
  });
});

describe("UPD-5: comparing by item ID", () => {
  const a = concept("a", "A", "Alpha");
  const b = concept("b", "B", "Beta");
  const c = concept("c", "C", "Gamma");
  const d = concept("d", "D", "Delta");

  it("finds new, changed and removed items, leaving unchanged ones out", () => {
    const b2 = concept("b", "B", "Beta, rewritten");
    const result = compareVersions([a, b, c], [d, b2, a]);
    expect(result.added).toEqual([d]);
    expect(result.changed.map((change) => [change.before, change.after])).toEqual([[b, b2]]);
    expect(result.removed).toEqual([c]);
  });

  it("keeps the newer version's order for new and changed items, and the accepted copy's for removed ones", () => {
    const result = compareVersions(
      [a, b, c, d],
      [
        concept("f", "F", "f"),
        concept("d", "D", "d"),
        concept("e", "E", "e"),
        concept("b", "B", "b"),
      ],
    );
    expect(result.added.map((item) => item.id)).toEqual(["f", "e"]);
    expect(result.changed.map((change) => change.after.id)).toEqual(["d", "b"]);
    expect(result.removed.map((item) => item.id)).toEqual(["a", "c"]);
  });

  it("counts a changed policy as a change, without changed fields", () => {
    const reference = { ...a, policy: "reference" };
    const change = changed(a, reference);
    expect(change.policy).toEqual({ before: "memorize", after: "reference" });
    expect(change.fields).toEqual([]);
  });

  it("compares by revision: content that differs under the same revision is unchanged", () => {
    const reformatted = { ...a, content: { term: "A", body: "Alpha  " } };
    expect(compareVersions([a], [reformatted]).changed).toEqual([]);
  });

  it("treats an empty accepted copy as all new, and an empty newer version as all removed", () => {
    expect(compareVersions([], [a, b]).added).toEqual([a, b]);
    expect(compareVersions([a, b], []).removed).toEqual([a, b]);
  });
});

describe("UPD-6: silent versions", () => {
  it("is silent when nothing is new, changed or removed, whatever the order", () => {
    const a = concept("a", "A", "Alpha");
    const b = concept("b", "B", "Beta");
    expect(isSilent(compareVersions([a, b], [b, a]))).toBe(true);
    expect(isSilent(compareVersions([a], [a, b]))).toBe(false);
    expect(isSilent(compareVersions([a, b], [a]))).toBe(false);
    expect(isSilent(compareVersions([a], [{ ...a, policy: "reference" }]))).toBe(false);
  });
});

describe("UPD-8: the changes of a changed item", () => {
  it("lists each content field that differs, in the kind's order, with old and new values", () => {
    const change = changed(
      concept("a", "Old term", "Old body"),
      concept("a", "New term", "New body"),
    );
    expect(change.fields).toEqual([
      { field: "term", before: "Old term", after: "New term" },
      { field: "body", before: "Old body", after: "New body" },
    ]);
    expect(change.policy).toBeUndefined();
  });

  it("leaves out fields that stayed the same", () => {
    const change = changed(concept("a", "Term", "Old body"), concept("a", "Term", "New body"));
    expect(change.fields.map((field) => field.field)).toEqual(["body"]);
  });

  it("compares object fields by value, and reports a field that appeared or went away", () => {
    const before = quote("q", "Text", { type: "book", title: "Walden" }, "A note");
    const same = quote("q", "Text changed", { type: "book", title: "Walden" });
    expect(changed(before, same).fields).toEqual([
      { field: "text", before: "Text", after: "Text changed" },
      { field: "note", before: "A note", after: undefined },
    ]);
    const author = quote(
      "q",
      "Text",
      { type: "book", title: "Walden", author: "Thoreau" },
      "A note",
    );
    expect(changed(before, author).fields).toEqual([
      {
        field: "work",
        before: { type: "book", title: "Walden" },
        after: { type: "book", title: "Walden", author: "Thoreau" },
      },
    ]);
  });

  it("compares every field of both kinds when an item changes its kind", () => {
    const before = concept("x", "Term", "Body");
    const after = quote("x", "Text", { type: "book", title: "Walden" });
    expect(changed(before, after).fields.map((field) => field.field)).toEqual([
      "text",
      "work",
      "term",
      "body",
    ]);
  });

  it("compares the fields of a kind it doesn't know in the order they come", () => {
    const before: VersionItem = {
      id: "v",
      kind: "vocab",
      policy: "memorize",
      revision: "1",
      content: { de: "Haus", en: "house" },
    };
    const after: VersionItem = { ...before, revision: "2", content: { de: "Haus", en: "home" } };
    expect(changed(before, after).fields).toEqual([
      { field: "en", before: "house", after: "home" },
    ]);
  });
});

describe("UPD-9: the words of the tested fields", () => {
  it("lowercases, and drops Markdown syntax, punctuation and link targets", () => {
    const item = concept(
      "a",
      "Spaced repetition",
      "**Reviews** come back _later_, see [the FSRS paper](https://example.com/fsrs-paper) or <https://example.org>.\n\n| a | b |\n| - | - |\n| `git` | 2 |",
    );
    expect(testedWords(item)).toEqual([
      "spaced",
      "repetition",
      "reviews",
      "come",
      "back",
      "later",
      "see",
      "the",
      "fsrs",
      "paper",
      "or",
      "a",
      "b",
      "git",
      "2",
    ]);
  });

  it("keeps letters with accents and other scripts as words", () => {
    expect(testedWords(concept("a", "Café", "Grüße, 東京"))).toEqual(["café", "grüße", "東京"]);
  });

  it("reads only the tested fields", () => {
    const item = quote("q", "The text", { type: "book", title: "Walden" }, "A note");
    expect(testedWords(item)).toEqual(["the", "text"]);
  });
});

describe("UPD-9: word similarity", () => {
  const sentence = (text: string) => text.split(" ");

  it("is 1 for the same words and for two empty texts", () => {
    expect(wordSimilarity(sentence("a b c"), sentence("a b c"))).toBe(1);
    expect(wordSimilarity([], [])).toBe(1);
  });

  it("is 0 when nothing is shared, or one side is empty", () => {
    expect(wordSimilarity(sentence("a b c"), sentence("x y z"))).toBe(0);
    expect(wordSimilarity(sentence("a b c"), [])).toBe(0);
  });

  it("is twice the longest common subsequence over both lengths", () => {
    // "a c d" is common: 2 × 3 / (4 + 5)
    expect(wordSimilarity(sentence("a b c d"), sentence("a c x d y"))).toBeCloseTo(6 / 9);
  });

  it("counts words that moved as far as their order allows", () => {
    // Two sentences swapped: only one of them stays in order.
    const first = "the stability grows with every review";
    const second = "difficulty slows it down";
    const similarity = wordSimilarity(
      sentence(`${first} ${second}`),
      sentence(`${second} ${first}`),
    );
    expect(similarity).toBeCloseTo((2 * 6) / 20);
  });

  it("handles long texts with a local edit quickly", () => {
    const long = Array.from({ length: 5000 }, (_, i) => `w${i}`);
    const edited = [...long.slice(0, 2500), "inserted", ...long.slice(2500)];
    const start = performance.now();
    expect(wordSimilarity(long, edited)).toBeCloseTo(10000 / 10001);
    expect(performance.now() - start).toBeLessThan(50);
  });
});

describe("UPD-9: big changes", () => {
  const body =
    "How many days it takes for retrievability to fall from 100% to 90%. It grows with every successful review.";
  const learned = concept("s", "Stability", body);

  it("is no big change for a fixed typo or a small addition", () => {
    const typo = concept("s", "Stability", body.replace("successful", "succesful"));
    expect(isBigChange(changed(learned, typo), true)).toBe(false);
    const added = concept("s", "Stability", `${body} Easy answers grow it most.`);
    expect(isBigChange(changed(learned, added), true)).toBe(false);
  });

  it("is a big change when most of the text was rewritten", () => {
    const rewrite = concept(
      "s",
      "Stability",
      "The interval at which recall probability reaches nine tenths; FSRS raises it after each pass.",
    );
    expect(isBigChange(changed(learned, rewrite), true)).toBe(true);
  });

  it("puts the line at half of the words", () => {
    // The tested words are the term and the body: "t one two three", 4 words.
    const before = concept("h", "T", "one two three");
    // "t one" kept of 4 and 4: 2 × 2 / 8 is exactly half, not below it.
    const twoKept = concept("h", "T", "one x y");
    expect(wordSimilarity(testedWords(before), testedWords(twoKept))).toBe(BIG_CHANGE_BELOW);
    expect(isBigChange(changed(before, twoKept), true)).toBe(false);
    // Only "t" kept: 2 × 1 / 8.
    const oneKept = concept("h", "T", "x y z");
    expect(isBigChange(changed(before, oneKept), true)).toBe(true);
  });

  it("is never a big change without a card", () => {
    const rewrite = concept("s", "Stability", "Something else entirely.");
    expect(isBigChange(changed(learned, rewrite), false)).toBe(false);
  });

  it("is never a big change for a quote or an item that became a reference item", () => {
    const before = quote("q", "The text of the quote", { type: "book", title: "Walden" });
    const after = quote("q", "Something else entirely", { type: "book", title: "Walden" });
    expect(isBigChange(changed(before, after), true)).toBe(false);
    const reference = concept("s", "Stability", "Something else entirely.", {
      policy: "reference",
    });
    expect(isBigChange(changed(learned, reference), true)).toBe(false);
  });

  it("is never a big change when only the policy changed", () => {
    const back = { ...learned, policy: "memorize" };
    const fromReference = { ...learned, policy: "reference" };
    expect(isBigChange(changed(fromReference, back), true)).toBe(false);
  });

  it("is no big change when only Markdown syntax changed", () => {
    const bold = concept("s", "Stability", body.replace("successful", "**successful**"));
    expect(isBigChange(changed(learned, bold), true)).toBe(false);
  });

  it("is a big change when the tested text was emptied of words", () => {
    const empty = concept("s", "—", "…");
    expect(isBigChange(changed(learned, empty), true)).toBe(true);
  });
});
