// Where a quote's key phrase stands in its text, worked out alike by the
// feed's check and the app. docs/architecture/feed-format.md (FEED-22)
import { normalizeTerm } from "./normalize.ts";

/** Letters of scripts that put no spaces between words. */
const SPACELESS =
  /[\p{sc=Han}\p{sc=Hiragana}\p{sc=Katakana}\p{sc=Thai}\p{sc=Lao}\p{sc=Khmer}\p{sc=Myanmar}]/u;

/** Whether a text has words that no spaces part, so whole words can't be told. */
export const isSpaceless = (text: string) => SPACELESS.test(text);

/**
 * Finds the phrase as whole words, with the same capitals, where a space
 * stands for any run of spaces and line breaks. The text is searched in NFC.
 */
export function phrasePattern(phrase: string, flags = ""): RegExp {
  const words = normalizeTerm(phrase);
  const pattern = words.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/ /g, "\\s+");
  const before = isSpaceless(words.slice(0, 1)) ? "" : "(?<![\\p{L}\\p{N}])";
  const after = isSpaceless(words.slice(-1)) ? "" : "(?![\\p{L}\\p{N}])";
  return new RegExp(`${before}${pattern}${after}`, `u${flags}`);
}
