// The key phrase and the clip of a quote (docs/architecture/feed-format.md, FEED-22).
import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import * as feed from "../src/index.ts";

const { checkFeed, kindOf } = feed;

type Item = { kind: string; [field: string]: unknown };
const revision = (item: Item) => feed.revision(item);
const hash = (content: unknown[]) =>
  `sha256:${createHash("sha256").update(JSON.stringify(content)).digest("hex")}`;

const sha256 = "0123456789abcdef".repeat(4);
const clip = { src: "clips/wise.mp3", sha256 };
const TEXT = "The art of being **wise** is the art of\nknowing what to overlook.";
const QUOTE = {
  id: "overlook",
  kind: "quote",
  policy: "resurface",
  text: TEXT,
  work: { type: "book", title: "The Principles of Psychology" },
};
const EPISODE = { ...QUOTE, work: { type: "podcast", title: "Attention" } };

async function problem(item: Item) {
  const items = [{ ...item, revision: await revision(item) }];
  const checked = await checkFeed({ format: 1, source: { title: "T", language: "en" }, items });
  if (checked.ok) return null;
  return checked.problem.kind === "invalid" ? checked.problem.message : checked.problem.kind;
}

describe("FEED-22: a quote's phrase", () => {
  it.each([
    ["at the end", TEXT, "what to overlook"],
    ["across a line break", TEXT, "art of knowing"],
    ["with other spaces", TEXT, " to  overlook "],
    ["inside emphasis", TEXT, "wise"],
    ["with signs of its own", "Use C++ (or Rust), he said.", "C++ (or Rust)"],
    ["next to a link's address", "Read [the book](https://e.org/a) today.", "the book"],
    ["in a block quote of several lines", "> We forget\n> to remember.", "forget to remember"],
    ["with accents written in two ways", "Un café noir.", "café noir".normalize("NFD")],
    [
      "with accents in the text written in two parts",
      "Un café noir.".normalize("NFD"),
      "café noir",
    ],
    ["in a script without spaces", "他说重要的事情要说三遍。", "重要的事情"],
    ["also as part of another word", "An artist needs art.", "art"],
  ])("can stand %s", async (_, text, phrase) => {
    expect(await problem({ ...QUOTE, text, phrase })).toBeNull();
  });

  it.each([
    [
      "isn't there",
      TEXT,
      "what to forget",
      "doesn't stand in the quote's text letter by letter, \"what to forget\".",
    ],
    [
      "has other capitals",
      TEXT,
      "What to overlook",
      "doesn't stand in the quote's text letter by letter, \"What to overlook\".",
    ],
    [
      "runs over two paragraphs",
      "We forget\n\nto remember.",
      "forget to",
      "doesn't stand in the quote's text letter by letter, \"forget to\".",
    ],
    [
      "runs over a forced line break",
      "We forget  \nto remember.",
      "forget to",
      "doesn't stand in the quote's text letter by letter, \"forget to\".",
    ],
    [
      "is part of a word",
      TEXT,
      "over",
      "doesn't stand in the quote's text letter by letter, \"over\".",
    ],
    [
      "is there twice",
      "To be or not to be, be wise.",
      "be",
      'stands in the quote\'s text more than once, "be".',
    ],
    [
      "holds Markdown",
      TEXT,
      "being **wise**",
      "holds a sign of Markdown. Copy only words from the quote.",
    ],
    [
      "has too many words",
      "One two three four five six seven eight.",
      "two three four five six seven eight",
      "has more than 6 words.",
    ],
    [
      "is the whole quote",
      "Know thyself.",
      "Know thyself",
      "is the whole quote. Pick its most important words.",
    ],
    ["says nothing", "I am – here.", "– ", "needs at least 2 letters or digits."],
    [
      "stands only in code",
      "Run `git push` now.",
      "git push",
      "doesn't stand in the quote's text letter by letter, \"git push\".",
    ],
    [
      "stands only in an address",
      "Read [this](https://e.org/deep-work) now.",
      "deep-work",
      "doesn't stand in the quote's text letter by letter, \"deep-work\".",
    ],
    [
      "stands in an address too",
      "Read [focus](https://e.org/focus) now.",
      "focus",
      'stands in the quote\'s text more than once, "focus".',
    ],
  ])("is refused when it %s", async (_, text, phrase, sentence) => {
    expect(await problem({ ...QUOTE, text, phrase })).toBe(`items[0].phrase ${sentence}`);
  });
});

describe("FEED-22: a quote's clip", () => {
  it("belongs to a podcast", async () => {
    expect(await problem({ ...EPISODE, clip })).toBeNull();
    expect(await problem({ ...QUOTE, clip })).toBe(
      "items[0].clip belongs to a quote from a podcast, and this one is from a book.",
    );
  });

  it("is a file of the item, stored under its hash (MEDIA-1, MEDIA-5)", () => {
    const item = { ...EPISODE, clip, phrase: "wise" };
    expect(kindOf("quote")?.files?.(item)).toEqual([{ field: "clip", sha256 }]);
    expect(kindOf("quote")?.content(item)).toEqual({
      text: TEXT,
      work: EPISODE.work,
      phrase: "wise",
      clip: { src: `media/${sha256}`, sha256 },
    });
  });
});

describe("FEED-6: the revision of a quote with a phrase or a clip", () => {
  const base = ["quote", TEXT, "podcast", "Attention", "", ""];

  it("covers them after the other fields, and changes nothing for quotes without them", async () => {
    expect(await revision(EPISODE)).toBe(hash(base));
    expect(await revision({ ...EPISODE, phrase: " to  overlook" })).toBe(
      hash([...base, { phrase: "to overlook" }]),
    );
    expect(await revision({ ...EPISODE, clip })).toBe(hash([...base, { clip: sha256 }]));
    expect(await revision({ ...EPISODE, clip: { ...clip, src: "elsewhere.mp3" } })).toBe(
      await revision({ ...EPISODE, clip }),
    );
  });
});
