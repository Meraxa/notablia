// What the schema can't check of a quote (FEED-22).
// docs/architecture/feed-format.md
import type { QuoteItem } from "./kinds/index.ts";
import { normalizeTerm } from "./normalize.ts";
import { phrasePattern } from "./quote.ts";

const MAX_WORDS = 6;
/** The signs Markdown gives a meaning, so a phrase never spans two parts of the quote. */
const MARKDOWN_SIGN = /[*_`~|\\[\]<>]/;

/** Ends a paragraph or a line, over which no phrase runs. */
const BREAK = "\u0001";

/** The quote with its paragraphs and lines apart, without the signs of a block quote. */
const partsOf = (text: string) =>
  text
    .normalize("NFC")
    .replace(/^ {0,3}(?:> ?)+/gm, "")
    .replace(/(?:\\| {2,})\n|\n[ \t]*\n\s*/g, BREAK);

/** The same without code and the addresses of its links. */
const readText = (parts: string) =>
  parts
    .replace(/(`+)(?!`)[\s\S]*?(?<!`)\1(?!`)/g, "`")
    .replace(/\]\([^)\n]*\)/g, "]")
    .replace(/^ {0,3}\[[^\]\n]+\]:[^\n]*$/gm, "")
    .replace(/<?\bhttps?:[^\s>]*>?/g, "");

const count = (phrase: string, text: string) =>
  [...text.matchAll(phrasePattern(phrase, "g"))].length;

const wordsIn = (text: string) => text.match(/[\p{L}\p{N}]+/gu) ?? [];

/**
 * FEED-22: a quote's phrase leaves one gap that can be filled in, and only a
 * podcast's quote has a clip. Returns the problem's sentence, without the
 * item's position, such as `.phrase stands twice …`.
 */
export function checkQuote({ text, work, phrase, clip }: QuoteItem): string | undefined {
  if (clip && work.type !== "podcast") {
    return ".clip belongs to a quote from a podcast, and this one is from a book.";
  }
  if (phrase === undefined) return undefined;
  const words = normalizeTerm(phrase);
  if (MARKDOWN_SIGN.test(words)) {
    return ".phrase holds a sign of Markdown. Copy only words from the quote.";
  }
  const letters = wordsIn(words).join("").length;
  if (letters < 2) return ".phrase needs at least 2 letters or digits.";
  if (words.split(" ").length > MAX_WORDS) return `.phrase has more than ${MAX_WORDS} words.`;
  const parts = partsOf(text);
  const read = readText(parts);
  // Also in the raw text: a second place in code or in an address would leave a gap there.
  const [shown, anywhere] = [count(words, read), count(words, parts)];
  if (shown === 0) {
    return `.phrase doesn't stand in the quote's text letter by letter, "${words}".`;
  }
  if (anywhere > 1) return `.phrase stands in the quote's text more than once, "${words}".`;
  if (wordsIn(read).join(" ") === wordsIn(words).join(" ")) {
    return ".phrase is the whole quote. Pick its most important words.";
  }
  return undefined;
}
