// Which words can be typed, and how a typed answer is compared (VOC-7,
// VOC-10, VOC-12). docs/architecture/vocabulary.md, "Ways to practise" and
// "The cards"
import type { VocabContent } from "./index";

const isEnglish = (language: string) => /^en(-|$)/i.test(language);

/** What both sides of a comparison are turned into (VOC-10). */
function prepare(text: string, language: string): string {
  const plain = text
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    // Apostrophes as keyboards write them, the accents on a German one included.
    .replace(/['’‘ʼ`´]/g, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
  return isEnglish(language) ? plain.replace(/^(to|an?|the) /, "") : plain;
}

const withoutParentheses = (text: string) => text.replace(/\([^()]*\)/g, "");
const openParentheses = (text: string) => text.replace(/[()]/g, "");

/** A text prepared without its parentheses' content, and with it (VOC-10). */
function forms(text: string, language: string): string[] {
  return [withoutParentheses(text), openParentheses(text)]
    .map((form) => prepare(form, language))
    .filter((form) => form !== "");
}

/** Whether what was typed is one of `answers` (VOC-10). */
function isOneOf(typed: string, answers: readonly string[], language: string): boolean {
  const prepared = prepare(openParentheses(typed), language);
  return answers.some((answer) => forms(answer, language).includes(prepared));
}

/** The word without what doesn't count: parentheses and, in English, a leading "to" or article. */
function core({ word, language }: VocabContent): string {
  const plain = withoutParentheses(word).replace(/\s+/g, " ").trim();
  return isEnglish(language) ? plain.replace(/^(to|an?|the) /i, "") : plain;
}

/** Whether a word can be typed: short, and no sentence or choice of words (VOC-7). */
export function canType(content: VocabContent): boolean {
  const text = core(content);
  return (
    /[\p{L}\p{N}]/u.test(text) &&
    text.split(" ").length <= 3 &&
    [...text].length <= 40 &&
    !/[.!?…]$/.test(text) &&
    !text.includes("/")
  );
}

/** Another word that is right too, and how the one asked for starts (VOC-12). */
export interface OtherWord {
  word: string;
  /** The first letter of the word asked for. */
  startsWith: string;
}

/** What a typed answer is: right, wrong, or another word with the same translation. */
export type TypedCheck =
  | { verdict: "right" }
  | { verdict: "wrong" }
  | { verdict: "other"; other: OtherWord };

/** Compares a typed answer with the word (VOC-10, VOC-12). `words` are those of its source. */
export function checkTyped(
  typed: string,
  asked: VocabContent,
  words: Iterable<VocabContent>,
): TypedCheck {
  const { language, translationLanguage } = asked;
  if (isOneOf(typed, [asked.word, ...asked.accept], language)) return { verdict: "right" };
  const translations = forms(asked.translation, translationLanguage);
  for (const other of words) {
    if (
      other.language === language &&
      other.translationLanguage === translationLanguage &&
      isOneOf(typed, [other.word], language) &&
      forms(other.translation, translationLanguage).some((form) => translations.includes(form))
    ) {
      const [startsWith = ""] = core(asked).match(/[\p{L}\p{N}]\p{M}*/u) ?? [];
      return { verdict: "other", other: { word: other.word, startsWith } };
    }
  }
  return { verdict: "wrong" };
}
