import { describe, expect, it } from "vitest";
import { canSay, canType, checkAnswers } from "./answers";
import type { VocabContent } from "./index";

const word = (change: Partial<VocabContent>): VocabContent => ({
  word: "mistake",
  translation: "Fehler",
  language: "en",
  translationLanguage: "de",
  accept: [],
  example: null,
  exampleTranslation: null,
  note: null,
  sound: null,
  image: null,
  ...change,
});

describe("VOC-7: which words are typed", () => {
  it.each([
    "board game",
    "to look forward to",
    "the day after tomorrow",
    "to give up (something you like very much)",
    "ice-cream",
    "x".repeat(40),
  ])("types %s", (text) => {
    expect(canType(word({ word: text }))).toBe(true);
  });

  it.each([
    "Nice to meet you",
    "Really?",
    "Thanks!",
    "I see.",
    "Well…",
    "his/her",
    "x".repeat(41),
    "(informal)",
    "&",
  ])("doesn't type %s", (text) => {
    expect(canType(word({ word: text }))).toBe(false);
  });

  it("counts a leading article in other languages than English", () => {
    expect(canType(word({ word: "a la de cinco", language: "es" }))).toBe(false);
    expect(canType(word({ word: "a la de cinco", language: "en-GB" }))).toBe(true);
  });
});

describe("VOC-20: which words are said", () => {
  it.each([
    "board game",
    "Nice to meet you.",
    "I'd rather you didn't mention it to anyone",
    "to give up (something you like very much, such as smoking)",
    "Really – you think so?",
  ])("asks to say %s", (text) => {
    expect(canSay(word({ word: text }))).toBe(true);
  });

  it.each([
    "I'd rather you didn't mention it to anyone else",
    "his/her",
    "as … as",
    "as ... as",
    "(informal)",
    "&",
  ])("doesn't ask to say %s", (text) => {
    expect(canSay(word({ word: text }))).toBe(false);
  });
});

describe("VOC-23: what was heard", () => {
  it("is right when one of the alternatives is", () => {
    const asked = word({ word: "Nice to meet you." });
    expect(checkAnswers(["nice to meat you", "Nice to meet you"], asked, [])).toEqual({
      verdict: "right",
    });
    expect(checkAnswers(["nice to meat you", "night to meet you"], asked, [])).toEqual({
      verdict: "wrong",
    });
  });

  it("is another right word only when no alternative is the one asked for", () => {
    const words = [word({}), word({ word: "fault" })];
    expect(checkAnswers(["fort", "fault"], word({}), words)).toMatchObject({ verdict: "other" });
    expect(checkAnswers(["fault", "mistake"], word({}), words)).toEqual({ verdict: "right" });
  });
});

describe("VOC-10: what counts as right", () => {
  it.each([
    ["mistake", "mistake"],
    ["mistake", "  MISTAKE. "],
    ["café", "cafe"],
    ["cafe", "Café"],
    ["naïve", "nai\u0308ve"],
    ["don't", "dont"],
    ["don’t", "don´t"],
    ["ice-cream", "ice cream"],
    ["to optimize", "optimize"],
    ["optimize", "to optimize"],
    ["chef", "a chef"],
    ["an apple", "the apple"],
    ["board (game)", "board"],
    ["board (game)", "board game"],
    ["board (game)", "Board (game)"],
    ["colo(u)r", "color"],
    ["colo(u)r", "colour"],
    ["(to) run", "run"],
  ])("%s, typed as %j", (text, typed) => {
    expect(checkAnswers([typed], word({ word: text }), [])).toEqual({ verdict: "right" });
  });

  it.each([
    ["mistake", "mistakes"],
    ["form", "from"],
    ["ice cream", "icecream"],
    ["board game", "game"],
    ["mistake", "to a mistake"],
    ["mistake", "Fehler"],
    ["(informal)", ""],
  ])("%s isn't %j", (text, typed) => {
    expect(checkAnswers([typed], word({ word: text }), [])).toEqual({ verdict: "wrong" });
  });

  it("takes the other spellings the list accepts", () => {
    const colour = word({ word: "colour", accept: ["color"] });
    expect(checkAnswers(["Color"], colour, [])).toEqual({ verdict: "right" });
  });

  it("ignores a leading article only in English", () => {
    const french = word({ word: "an", language: "fr" });
    expect(checkAnswers(["the an"], french, [])).toEqual({ verdict: "wrong" });
    expect(checkAnswers(["the an"], { ...french, language: "en-US" }, [])).toEqual({
      verdict: "right",
    });
  });
});

describe("VOC-12: another word that is right too", () => {
  const asked = word({});
  const fault = word({ word: "fault", translation: "fehler" });

  it("names it, and how the word asked for starts", () => {
    expect(checkAnswers(["a fault"], asked, [asked, fault])).toEqual({
      verdict: "other",
      other: { word: "fault", startsWith: "m" },
    });
    const verb = word({ word: "(to) the élan", translation: "Schwung" });
    const drive = word({ word: "drive", translation: "Schwung" });
    expect(checkAnswers(["drive"], verb, [drive])).toMatchObject({ other: { startsWith: "é" } });
  });

  it("doesn't count a word with another translation, or of another language", () => {
    const guilt = word({ word: "guilt", translation: "Schuld" });
    expect(checkAnswers(["guilt"], asked, [guilt])).toEqual({ verdict: "wrong" });
    const french = word({ word: "faute", language: "fr" });
    expect(checkAnswers(["faute"], asked, [french])).toEqual({ verdict: "wrong" });
  });

  it("rates the word asked for as right, even if another item has it too", () => {
    expect(checkAnswers(["mistake"], asked, [word({})])).toEqual({ verdict: "right" });
  });
});
