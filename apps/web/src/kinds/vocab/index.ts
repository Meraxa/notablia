// The word in the app: a word or phrase with its translation, learned in both
// directions with flip cards and by typing it.
// docs/architecture/vocabulary.md and search.md.

// Types only: the package's index also loads the feed check, whose schema
// compiler needs eval, which the app's CSP forbids (APP-9).
import type { VocabContent as FeedVocabContent } from "@notablia/feed";
import { markdownText } from "@/lib/markdown";
import type { AppKind } from "../kind";

/** A word's content as the app reads it: a missing example or note is null. */
export interface VocabContent
  extends Pick<FeedVocabContent, "word" | "translation" | "language" | "translationLanguage"> {
  /** Other ways to write the word that count as right (VOC-10). */
  accept: readonly string[];
  example: string | null;
  exampleTranslation: string | null;
  note: string | null;
  /** The SHA-256 of the word's sound (VOC-17); null without one, or one notablia doesn't keep. */
  sound: string | null;
}

/** What a word shows under its headline: its translation, example and note. */
export interface VocabShown {
  kind: "vocab";
  word: VocabContent;
}

const text = (value: unknown) => (typeof value === "string" ? value : null);

/** notablia's own files are at `media/<sha256>`; a feed with an address names its host's. */
const OWN_FILE = /^media\/([0-9a-f]{64})$/;

function soundHash(value: unknown): string | null {
  const src = (value as { src?: unknown } | null | undefined)?.src;
  return (typeof src === "string" && OWN_FILE.exec(src)?.[1]) || null;
}

export const vocab: AppKind<VocabContent, VocabShown> = {
  kind: "vocab",
  policies: ["memorize"],
  markdownFields: ["example", "exampleTranslation", "note"],
  read({ word, translation, language, translationLanguage, accept, ...rest }) {
    if (
      typeof word !== "string" ||
      typeof translation !== "string" ||
      typeof language !== "string" ||
      typeof translationLanguage !== "string"
    ) {
      return null;
    }
    return {
      word,
      translation,
      language,
      translationLanguage,
      accept: Array.isArray(accept) ? accept.filter((entry) => typeof entry === "string") : [],
      example: text(rest.example),
      exampleTranslation: text(rest.exampleTranslation),
      note: text(rest.note),
      sound: soundHash(rest.sound),
    };
  },
  headline: (content) => content.word,
  searchable: ({ word, translation, accept, example, exampleTranslation, note }) => ({
    name: word,
    text: [
      word,
      translation,
      ...accept,
      ...[example, exampleTranslation, note].flatMap((part) => (part ? [markdownText(part)] : [])),
    ],
  }),
  shown: (word) => ({ kind: "vocab", word }),
};
