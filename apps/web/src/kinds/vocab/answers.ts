// Which words can be typed or said, and how an answer is compared (VOC-7,
// VOC-10, VOC-12, VOC-20, VOC-23). docs/architecture/vocabulary.md
import type { VocabContent } from "./index";

const isEnglish = (language: string) => /^en(-|$)/i.test(language);

/** What both sides of a comparison are turned into (VOC-10); without a language, no article goes. */
export function prepare(text: string, language = ""): string {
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

export const withoutParentheses = (text: string) => text.replace(/\([^()]*\)/g, "");
export const openParentheses = (text: string) => text.replace(/[()]/g, "");

/** A text prepared without its parentheses' content, and with it (VOC-10). */
export function forms(text: string, language = ""): string[] {
  return [withoutParentheses(text), openParentheses(text)]
    .map((form) => prepare(form, language))
    .filter((form) => form !== "");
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

/** Whether a word can be said: a word or a short phrase, and no choice or gap (VOC-20). */
export function canSay({ word }: VocabContent): boolean {
  const words = withoutParentheses(word)
    .split(/\s+/)
    .filter((part) => /[\p{L}\p{N}]/u.test(part));
  return words.length > 0 && words.length <= 8 && !/\/|…|\.\.\./.test(withoutParentheses(word));
}

/** Another word that is right too, and how the one asked for starts (VOC-12). */
export interface OtherWord {
  word: string;
  /** The first letter of the word asked for. */
  startsWith: string;
}

/** What an answer is: right, wrong, or another word with the same translation. */
export type AnswerCheck =
  { verdict: "right" } | { verdict: "wrong" } | { verdict: "other"; other: OtherWord };

/**
 * Compares an answer with the word (VOC-10, VOC-12): what was typed, or each
 * alternative the browser heard, of which one must fit (VOC-23). `words` are
 * those of its source.
 */
export function checkAnswers(
  answers: readonly string[],
  asked: VocabContent,
  words: Iterable<VocabContent>,
): AnswerCheck {
  const { language, translationLanguage } = asked;
  const given = new Set(answers.map((answer) => prepare(openParentheses(answer), language)));
  const isGiven = (word: string) => forms(word, language).some((form) => given.has(form));
  if ([asked.word, ...asked.accept].some(isGiven)) return { verdict: "right" };
  const translations = forms(asked.translation, translationLanguage);
  for (const other of words) {
    if (
      other.language === language &&
      other.translationLanguage === translationLanguage &&
      isGiven(other.word) &&
      forms(other.translation, translationLanguage).some((form) => translations.includes(form))
    ) {
      const [startsWith = ""] = core(asked).match(/[\p{L}\p{N}]\p{M}*/u) ?? [];
      return { verdict: "other", other: { word: other.word, startsWith } };
    }
  }
  return { verdict: "wrong" };
}
