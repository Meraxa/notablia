import { describe, expect, it } from "vitest";
import type { VocabContent } from "./index";
import { canType, checkTyped } from "./typed";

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
    expect(checkTyped(typed, word({ word: text }), [])).toEqual({ verdict: "right" });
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
    expect(checkTyped(typed, word({ word: text }), [])).toEqual({ verdict: "wrong" });
  });

  it("takes the other spellings the list accepts", () => {
    const colour = word({ word: "colour", accept: ["color"] });
    expect(checkTyped("Color", colour, [])).toEqual({ verdict: "right" });
  });

  it("ignores a leading article only in English", () => {
    const french = word({ word: "an", language: "fr" });
    expect(checkTyped("the an", french, [])).toEqual({ verdict: "wrong" });
    expect(checkTyped("the an", { ...french, language: "en-US" }, [])).toEqual({
      verdict: "right",
    });
  });
});

describe("VOC-12: another word that is right too", () => {
  const asked = word({});
  const fault = word({ word: "fault", translation: "fehler" });

  it("names it, and how the word asked for starts", () => {
    expect(checkTyped("a fault", asked, [asked, fault])).toEqual({
      verdict: "other",
      other: { word: "fault", startsWith: "m" },
    });
    const verb = word({ word: "(to) the élan", translation: "Schwung" });
    const drive = word({ word: "drive", translation: "Schwung" });
    expect(checkTyped("drive", verb, [drive])).toMatchObject({ other: { startsWith: "é" } });
  });

  it("doesn't count a word with another translation, or of another language", () => {
    const guilt = word({ word: "guilt", translation: "Schuld" });
    expect(checkTyped("guilt", asked, [guilt])).toEqual({ verdict: "wrong" });
    const french = word({ word: "faute", language: "fr" });
    expect(checkTyped("faute", asked, [french])).toEqual({ verdict: "wrong" });
  });

  it("rates the word asked for as right, even if another item has it too", () => {
    expect(checkTyped("mistake", asked, [word({})])).toEqual({ verdict: "right" });
  });
});
