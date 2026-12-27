import type { ReactNode } from "react";
import type { VocabContent } from "@/kinds";
import { Card } from "./card";
import { WORD_PICTURE } from "./picture.sample";
import { WordCard, WordContent } from "./word-card";

export default { title: "Components / Word card" };

const word: VocabContent = {
  word: "thorough",
  translation: "gründlich",
  language: "en",
  translationLanguage: "de",
  accept: [],
  example: "He gave the draft a **thorough** read.",
  exampleTranslation: "Er hat den Entwurf **gründlich** gelesen.",
  note: "Say it like *THUH-ruh*. Not to be confused with “through”.",
  sound: null,
  image: null,
};
const source = "English vocabulary";
const url = "https://example.com/words/thorough";
const noop = () => {};

const Frame = ({ children }: { children: ReactNode }) => (
  <div className="grid max-w-xl gap-6">{children}</div>
);

/** The word, to recall its translation. */
export const Front = () => (
  <Frame>
    <WordCard source={source} direction="understand" word={word} url={url} revealed={false} />
  </Frame>
);

/** Turned over: the translation, an example, a note and Open in source. */
export const Answer = () => (
  <Frame>
    <WordCard source={source} direction="understand" word={word} url={url} revealed />
  </Frame>
);

/** The other direction, of a word with nothing but its translation. */
export const OnlyTranslation = () => (
  <Frame>
    <WordCard
      source={source}
      direction="produce"
      word={{ ...word, example: null, exampleTranslation: null, note: null }}
      url={null}
      revealed
    />
  </Frame>
);

/** A whole sentence, and a source with a long title. */
export const Sentence = () => (
  <Frame>
    <WordCard
      source="A vocabulary list with a rather long title that wraps on a phone"
      direction="produce"
      word={{
        ...word,
        word: "I'd rather you didn't mention it to anyone before the announcement.",
        translation: "Mir wäre lieber, du erwähnst es bis zur Bekanntgabe niemandem gegenüber.",
        example: null,
        exampleTranslation: null,
        note: null,
        sound: null,
        image: null,
      }}
      url={null}
      revealed
    />
  </Frame>
);

/** With a sound on the device: Play next to the word, on the front (VOC-17). */
export const WithSound = () => (
  <Frame>
    <WordCard
      source={source}
      direction="understand"
      word={word}
      url={url}
      revealed={false}
      onPlay={noop}
    />
  </Frame>
);

/** From German, Play comes with the word on the answer. */
export const WithSoundAnswer = () => (
  <Frame>
    <WordCard source={source} direction="produce" word={word} url={url} revealed onPlay={noop} />
  </Frame>
);

/** A long sentence leaves room for Play. */
export const SentenceWithSound = () => (
  <Frame>
    <WordCard
      source={source}
      direction="understand"
      word={{
        ...word,
        word: "I'd rather you didn't mention it to anyone before the announcement.",
        translation: "Mir wäre lieber, du erwähnst es bis zur Bekanntgabe niemandem gegenüber.",
      }}
      url={null}
      revealed={false}
      onPlay={noop}
    />
  </Frame>
);

/** A listening card: Play, and not the word (VOC-18). */
export const Listening = () => (
  <Frame>
    <WordCard
      source={source}
      direction="understand"
      word={word}
      url={url}
      revealed={false}
      listening
      onPlay={noop}
    />
  </Frame>
);

const game: VocabContent = {
  ...word,
  word: "board game",
  translation: "Brettspiel",
  example: "Do you know this **board game**?",
  exampleTranslation: "Kennst du dieses **Brettspiel**?",
  note: null,
};

/** From German, the picture comes with the question (VOC-29). */
export const WithPicture = () => (
  <Frame>
    <WordCard
      source={source}
      direction="produce"
      word={game}
      url={null}
      revealed={false}
      picture={WORD_PICTURE}
    />
  </Frame>
);

/** From English, only with the answer, above the translation. */
export const WithPictureAnswer = () => (
  <Frame>
    <WordCard
      source={source}
      direction="understand"
      word={game}
      url={null}
      revealed
      onPlay={noop}
      picture={WORD_PICTURE}
    />
  </Frame>
);

/** What Search and the changes view show under the word. */
export const Content = () => (
  <div className="max-w-md">
    <Card>
      <WordContent word={word} />
    </Card>
  </div>
);
