import { describe, expect, it } from "vitest";
import { contentHash, KINDS, normalizeBody, normalizeTerm, revision } from "../src/index.ts";

const concept = (term: string, body: string) => ({ kind: "concept", term, body });

const quote = (
  text: string,
  work: { type: "book" | "podcast"; title: string; author?: string },
  note?: string,
) => ({
  kind: "quote",
  text,
  work,
  ...(note === undefined ? {} : { note }),
});

/** One item of each kind, for checks that run over every kind. */
function lesson(title: string, steps: Array<{ type: string; body: string }>) {
  return { kind: "lesson" as const, title, steps };
}

const SAMPLES: Record<string, { kind: string }> = {
  concept: concept("Term", "Body"),
  quote: quote("Text", { type: "book", title: "Title" }),
  lesson: lesson("Title", [{ type: "text", body: "Body" }]),
  vocab: {
    kind: "vocab",
    word: "house",
    translation: "Haus",
    language: "en",
    translationLanguage: "de",
  } as { kind: string },
  command: { kind: "command", task: "List files", command: "ls" } as { kind: string },
  list: { kind: "list", title: "Title", entries: [] } as { kind: string },
  comparison: { kind: "comparison", title: "Title", sides: [], statements: [] } as { kind: string },
  diagram: { kind: "diagram", title: "Title", type: "flow", boxes: [], arrows: [] } as {
    kind: string;
  },
};

describe("FEED-6: revisions", () => {
  it("is sha256: followed by 64 lowercase hex digits", async () => {
    expect(await revision(concept("Term", "Body"))).toMatch(/^sha256:[0-9a-f]{64}$/);
  });

  it("hashes the JSON of kind, term and body", async () => {
    // The same hash, computed independently with Node's crypto module.
    const { createHash } = await import("node:crypto");
    const expected = createHash("sha256").update('["concept","Term","Body"]').digest("hex");
    expect(await revision(concept("Term", "Body"))).toBe(`sha256:${expected}`);
  });

  it("keeps the revision when only formatting changes", async () => {
    const base = await revision(
      concept("Spaced repetition", "Reviewing **just before** you forget.\n\nAgain later."),
    );
    const reformatted = await revision(
      concept(
        "  Spaced\trepetition \n",
        "\n\r\nReviewing   **just before**\tyou forget.   \r\n\r\n\r\n\r\nAgain later.  \n\n",
      ),
    );
    expect(reformatted).toBe(base);
  });

  it("changes the revision when a word changes", async () => {
    const a = await revision(concept("Term", "Reviewing just before you forget."));
    const b = await revision(concept("Term", "Reviewing just after you forget."));
    expect(a).not.toBe(b);
  });

  it("starts every kind's content with the kind, so two kinds never share a revision", () => {
    for (const kind of KINDS) {
      const sample = SAMPLES[kind.kind];
      if (!sample) throw new Error(`no sample item for the kind ${kind.kind}`);
      expect(kind.revisionContent(sample)[0]).toBe(kind.kind);
    }
  });

  it("refuses to fingerprint a kind notablia doesn't learn", async () => {
    await expect(revision({ kind: "video" })).rejects.toThrow('kind "video"');
  });

  it("treats composed and decomposed characters alike (NFC)", async () => {
    const composed = await revision(concept("Groß", "Café"));
    const decomposed = await revision(concept("Groß", "Café"));
    expect(decomposed).toBe(composed);
  });
});

describe("FEED-6: normalizing a term", () => {
  it("collapses whitespace and trims", () => {
    expect(normalizeTerm("  a \t b\n c  ")).toBe("a b c");
  });
});

describe("FEED-6: normalizing a body", () => {
  it("removes trailing whitespace and leading and trailing blank lines", () => {
    expect(normalizeBody("\n\nline one   \nline two\t\n\n")).toBe("line one\nline two");
  });

  it("turns three or more line breaks into two", () => {
    expect(normalizeBody("a\n\n\n\nb")).toBe("a\n\nb");
  });

  it("collapses runs of spaces and tabs inside a line", () => {
    expect(normalizeBody("one  two\t\tthree")).toBe("one two three");
  });

  it("keeps indentation, which nests lists and marks code", () => {
    expect(normalizeBody("- a\n    - b  c\n\n        code  here")).toBe(
      "- a\n    - b c\n\n        code here",
    );
  });

  it("keeps whitespace inside fenced code blocks", () => {
    const body = "Before  text\n\n```js\nconst  a =  1;\n```\n\nAfter  text";
    expect(normalizeBody(body)).toBe("Before text\n\n```js\nconst  a =  1;\n```\n\nAfter text");
  });

  it("keeps whitespace inside tilde fences, which close only with a long enough fence", () => {
    const body = "~~~~\na  b\n~~~\nc  d\n~~~~\ne  f";
    expect(normalizeBody(body)).toBe("~~~~\na  b\n~~~\nc  d\n~~~~\ne f");
  });

  it("keeps whitespace inside inline code", () => {
    expect(normalizeBody("Run  `git  log`  and ``a  `b`  c``  now")).toBe(
      "Run `git  log` and ``a  `b`  c`` now",
    );
  });

  it("treats an unmatched backtick as text", () => {
    expect(normalizeBody("a  `b  c")).toBe("a `b c");
  });
});

describe("Version content hash", () => {
  const feed = {
    format: 1,
    source: { title: "T", language: "en" },
    items: [
      { id: "a", kind: "concept", policy: "memorize", revision: "sha256:1", url: "https://x/" },
    ],
  };

  it("is stable for the same content", async () => {
    expect(await contentHash(structuredClone(feed))).toBe(await contentHash(feed));
  });

  it("changes when an item's URL changes, so new links reach the devices", async () => {
    const changed = structuredClone(feed);
    changed.items[0] = { ...feed.items[0], url: "https://y/" } as (typeof feed.items)[0];
    expect(await contentHash(changed)).not.toBe(await contentHash(feed));
  });

  it("changes when the source's title changes", async () => {
    const changed = { ...feed, source: { ...feed.source, title: "U" } };
    expect(await contentHash(changed)).not.toBe(await contentHash(feed));
  });

  it("changes when the source's description, license or credits change", async () => {
    const hash = await contentHash(feed);
    const changes = [
      { description: "About T." },
      { license: "CC-BY-4.0" },
      { credits: [{ title: "A work" }] },
    ];
    const hashes = await Promise.all(
      changes.map((change) => contentHash({ ...feed, source: { ...feed.source, ...change } })),
    );
    expect(new Set([hash, ...hashes]).size).toBe(4);
    const credited = { ...feed, source: { ...feed.source, credits: [{ title: "A work" }] } };
    const otherCredit = {
      ...feed,
      source: { ...feed.source, credits: [{ title: "A work", license: "MIT" }] },
    };
    expect(await contentHash(otherCredit)).not.toBe(await contentHash(credited));
  });

  it("changes when items are reordered", async () => {
    const two = { ...feed, items: [...feed.items, { ...feed.items[0], id: "b" }] } as typeof feed;
    const swapped = { ...two, items: [...two.items].reverse() };
    expect(await contentHash(swapped)).not.toBe(await contentHash(two));
  });
});

describe("FEED-6: quote revisions", () => {
  const book = {
    type: "book" as const,
    title: "The Principles of Psychology",
    author: "William James",
  };

  it("hashes the JSON of kind, text, work and note, a missing field as an empty string", async () => {
    const { createHash } = await import("node:crypto");
    const expected = createHash("sha256")
      .update('["quote","Text","book","Title","",""]')
      .digest("hex");
    expect(await revision(quote("Text", { type: "book", title: "Title" }))).toBe(
      `sha256:${expected}`,
    );
  });

  it("keeps the revision when only formatting changes", async () => {
    const a = await revision(quote("The art of being wise.", book, "A *note*."));
    const b = await revision(
      quote(
        "The art of  being wise.  \n",
        { ...book, title: " The Principles  of Psychology " },
        "A *note*.\n",
      ),
    );
    expect(a).toBe(b);
  });

  it("changes the revision when the text, the work or the note changes", async () => {
    const base = await revision(quote("Text", book, "Note"));
    expect(await revision(quote("Text!", book, "Note"))).not.toBe(base);
    expect(await revision(quote("Text", { ...book, type: "podcast" }, "Note"))).not.toBe(base);
    expect(await revision(quote("Text", { ...book, title: "Other" }, "Note"))).not.toBe(base);
    expect(await revision(quote("Text", { ...book, author: "Other" }, "Note"))).not.toBe(base);
    expect(await revision(quote("Text", book, "Other note"))).not.toBe(base);
    expect(await revision(quote("Text", book))).not.toBe(base);
  });
});
