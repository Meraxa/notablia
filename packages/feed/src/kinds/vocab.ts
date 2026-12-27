// The word: a word or phrase with its translation, learned in both directions.
// docs/architecture/feed-format.md, "Word", and vocabulary.md
import { imageContent, type MediaObject, storedMedia, usedFiles } from "../media.ts";
import { normalizeBody, normalizeTerm } from "../normalize.ts";
import type { Kind } from "./kind.ts";

export interface VocabContent {
  word: string;
  translation: string;
  language: string;
  translationLanguage: string;
  accept?: string[];
  example?: string;
  exampleTranslation?: string;
  note?: string;
  sound?: MediaObject;
  image?: MediaObject;
}

export interface VocabItem extends VocabContent {
  id: string;
  kind: "vocab";
  policy: "memorize";
  url?: string;
  revision: string;
}

export const vocab: Kind<{ kind: "vocab" } & VocabContent> = {
  kind: "vocab",
  description:
    "A word, phrase or sentence of a language the user learns, with its translation. It is learned in both directions, each on a schedule of its own: understanding the word, and finding it from its translation, with a flip card or by typing it. One item holds one meaning: a word with two meanings is two items.",
  policies: ["memorize"],
  fields: {
    word: {
      description:
        "The word, phrase or sentence in the language the user learns, such as board game or to rummage. Plain text.",
      type: "string",
      minLength: 1,
      maxLength: 200,
    },
    translation: {
      description: "Its translation into a language the user knows. Plain text.",
      type: "string",
      minLength: 1,
      maxLength: 200,
    },
    language: {
      description: "The language of word and example, a BCP 47 tag such as en or de-CH.",
      $ref: "#/$defs/language",
    },
    translationLanguage: {
      description:
        "The language of translation and exampleTranslation, a BCP 47 tag such as en or de-CH.",
      $ref: "#/$defs/language",
    },
    accept: {
      description:
        "Other ways to write the word that count as right when the user types it, such as color for colour. Capitals, accents and punctuation never matter, so they need no entry.",
      type: "array",
      maxItems: 10,
      items: {
        description: "Another way to write the word. Plain text.",
        type: "string",
        minLength: 1,
        maxLength: 200,
      },
    },
    example: {
      description: "A sentence that uses the word, in its language. Markdown.",
      type: "string",
      minLength: 1,
      maxLength: 1000,
    },
    exampleTranslation: {
      description: "The translation of example. Markdown.",
      type: "string",
      minLength: 1,
      maxLength: 1000,
    },
    note: {
      description: "Anything worth knowing about the word, such as its grammar. Markdown.",
      type: "string",
      minLength: 1,
      maxLength: 2000,
    },
    sound: {
      description:
        "The word spoken. Its file comes with an upload from a private repository; leave it out of a feed that is written by hand or by an agent.",
      $ref: "#/$defs/media",
    },
    image: {
      description:
        "A picture of what the word means, shown with the translation. It needs no alt, because the translation says the same. Its file comes with an upload, like the sound's.",
      $ref: "#/$defs/media",
    },
  },
  required: ["word", "translation", "language", "translationLanguage"],
  skills: ["understand", "produce"],
  tested: ["word", "translation"],
  revisionContent: (item) => [
    item.kind,
    normalizeTerm(item.word),
    normalizeTerm(item.translation),
    normalizeTerm(item.language),
    normalizeTerm(item.translationLanguage),
    (item.accept ?? []).map(normalizeTerm),
    normalizeBody(item.example ?? ""),
    normalizeBody(item.exampleTranslation ?? ""),
    normalizeBody(item.note ?? ""),
    // Only when there is one, so words without a sound keep the revision they
    // had before the field existed.
    ...(item.sound ? [item.sound.sha256] : []),
    ...imageContent(item.image),
  ],
  files: ({ sound, image }) => usedFiles({ sound, image }),
  content: ({
    word,
    translation,
    language,
    translationLanguage,
    accept,
    example,
    exampleTranslation,
    note,
    sound,
    image,
  }) => ({
    word,
    translation,
    language,
    translationLanguage,
    // An empty list has the revision of a missing one, so it is stored as one (KIND-3).
    ...(accept === undefined || accept.length === 0 ? {} : { accept }),
    ...(example === undefined ? {} : { example }),
    ...(exampleTranslation === undefined ? {} : { exampleTranslation }),
    ...(note === undefined ? {} : { note }),
    ...(sound === undefined ? {} : { sound: storedMedia(sound) }),
    ...(image === undefined ? {} : { image: storedMedia(image) }),
  }),
};
