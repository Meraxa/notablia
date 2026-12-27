import { describe, expect, it } from "vitest";
import {
  conceptContent,
  filesOf,
  headline,
  isMarkdownField,
  learns,
  quoteContent,
  schedules,
  searchable,
  shownContent,
  vocabContent,
} from "./index";

const concept = {
  kind: "concept",
  policy: "memorize",
  content: {
    term: "Spaced repetition",
    body: "Reviews **spread** over [time](https://example.com).",
  },
};
const quote = {
  kind: "quote",
  policy: "resurface",
  content: {
    text: "Simplify, *simplify*.",
    work: { type: "book", title: "Walden", author: "Henry David Thoreau" },
  },
};
const video = { kind: "video", policy: "memorize", content: { title: "A film" } };
const word = {
  kind: "vocab",
  policy: "memorize",
  content: {
    word: "thorough",
    translation: "gründlich",
    language: "en",
    translationLanguage: "de",
    accept: ["thoro"],
    example: "A **thorough** read.",
  },
};

describe("the kinds the app learns (KIND-5)", () => {
  it("learns each kind only with its own policies", () => {
    expect(learns(concept)).toBe(true);
    expect(learns({ ...concept, policy: "reference" })).toBe(true);
    expect(learns({ ...concept, policy: "resurface" })).toBe(false);
    expect(learns(quote)).toBe(true);
    expect(learns({ ...quote, policy: "memorize" })).toBe(false);
    expect(learns(word)).toBe(true);
    expect(learns({ ...word, policy: "reference" })).toBe(false);
    expect(learns(video)).toBe(false);
  });

  it("schedules what it learns, except reference items (KIND-8)", () => {
    expect(schedules(concept)).toBe(true);
    expect(schedules({ ...concept, policy: "reference" })).toBe(false);
    expect(schedules(quote)).toBe(true);
    expect(schedules(word)).toBe(true);
    expect(schedules(video)).toBe(false);
  });

  it("reads a kind's content only from an item of that kind", () => {
    expect(conceptContent(concept)).toEqual({ ...concept.content, image: null });
    expect(conceptContent(quote)).toBeNull();
    expect(quoteContent(quote)).toEqual({
      text: "Simplify, *simplify*.",
      work: { type: "book", title: "Walden", author: "Henry David Thoreau" },
      note: null,
    });
    expect(quoteContent(concept)).toBeNull();
    expect(vocabContent(word)).toEqual({
      ...word.content,
      exampleTranslation: null,
      sound: null,
      image: null,
      note: null,
    });
    expect(vocabContent(concept)).toBeNull();
  });
});

describe("the files an item uses (MEDIA-1, MEDIA-10)", () => {
  const file = (letter: string) => ({ src: "x", sha256: letter.repeat(64), alt: "A wave." });
  const [a, b] = [file("a"), file("b")];

  it("are a word's sound and picture, a concept's picture and those of a lesson's texts", () => {
    const spoken = { ...word, content: { ...word.content, sound: a, image: b } };
    expect(filesOf(spoken)).toEqual({ sounds: [a.sha256], pictures: [b.sha256] });
    const shown = { ...concept, content: { ...concept.content, image: a } };
    expect(filesOf(shown)).toEqual({ sounds: [], pictures: [a.sha256] });
    const steps = [
      { type: "text", body: "One.", image: a },
      { type: "text", body: "Two." },
      { type: "gallery", image: b },
    ];
    const lesson = { kind: "lesson", content: { title: "Prints", steps } };
    expect(filesOf(lesson)).toEqual({ sounds: [], pictures: [a.sha256] });
  });

  it("are none without media, or for a kind the app doesn't know (KIND-5)", () => {
    for (const item of [word, concept, quote, { ...video, content: { image: a } }]) {
      expect(filesOf(item)).toEqual({ sounds: [], pictures: [] });
    }
  });
});

describe("what each kind shows", () => {
  it("heads a concept with its term and a quote with its words without Markdown", () => {
    expect(headline(concept)).toBe("Spaced repetition");
    expect(headline(quote)).toBe("Simplify, simplify.");
  });

  it("shows a concept's explanation and the whole quote", () => {
    expect(shownContent(concept)).toEqual({
      kind: "concept",
      body: concept.content.body,
      image: null,
    });
    expect(shownContent(quote)).toEqual({ kind: "quote", ...quoteContent(quote) });
  });

  it("searches a concept by its term and a quote by its work (SEARCH-3)", () => {
    expect(searchable(concept)).toEqual({
      name: "Spaced repetition",
      text: ["Spaced repetition", "Reviews spread over time."],
    });
    expect(searchable(quote)).toEqual({
      name: "Walden",
      text: ["Simplify, simplify.", "Walden", "Henry David Thoreau", ""],
    });
  });

  it("heads a word with itself, and searches everything it says", () => {
    expect(headline(word)).toBe("thorough");
    expect(shownContent(word)).toEqual({ kind: "vocab", word: vocabContent(word) });
    expect(searchable(word)).toEqual({
      name: "thorough",
      text: ["thorough", "gründlich", "thoro", "A thorough read."],
    });
    expect(headline({ ...word, content: { word: "thorough" } })).toBeNull();
  });

  it("knows nothing of a kind it doesn't learn, or of broken content", () => {
    expect(headline(video)).toBeNull();
    expect(shownContent(video)).toBeNull();
    expect(searchable(video)).toBeNull();
    const broken = { ...quote, content: { text: "Words", work: { type: "film", title: "X" } } };
    expect(headline(broken)).toBeNull();
    expect(shownContent(broken)).toBeNull();
  });

  it("names the fields that hold Markdown, per kind (FEED-8)", () => {
    expect(isMarkdownField("concept", "body")).toBe(true);
    expect(isMarkdownField("concept", "term")).toBe(false);
    expect(isMarkdownField("quote", "text")).toBe(true);
    expect(isMarkdownField("quote", "note")).toBe(true);
    expect(isMarkdownField("quote", "body")).toBe(false);
    expect(isMarkdownField("vocab", "example")).toBe(true);
    expect(isMarkdownField("vocab", "word")).toBe(false);
    expect(isMarkdownField("video", "body")).toBe(false);
  });
});
