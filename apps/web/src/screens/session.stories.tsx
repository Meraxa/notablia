import type { Interval, Rating } from "@notablia/scheduler";
import type { VocabContent } from "@/kinds";
import { Session, type SessionCard, type SessionQuote, type SessionShown } from "./session";

export default { title: "Screens / Session" };

const noop = () => {};
const card: SessionCard = {
  kind: "note",
  source: "How notablia works",
  headline: "Spaced repetition",
  content: {
    kind: "concept",
    image: null,
    accept: [],
    body: "Reviewing something **just before you would forget it**, at intervals that grow each time you remember it.",
  },
  url: "https://docs.notablia.dev/guide/getting-started/what-is-notablia/",
};
const intervals: Record<Rating, Interval> = {
  1: { amount: 1, unit: "min" },
  2: { amount: 6, unit: "min" },
  3: { amount: 10, unit: "min" },
  4: { amount: 2, unit: "mo" },
};

// As in the app, the session fills the height of the page.
function story(props: {
  card?: SessionCard;
  left?: number;
  revealed: boolean;
  rating?: boolean;
  unsaved?: boolean;
  markUnsaved?: boolean;
  undo?: string;
  sourceTitle?: string;
}) {
  return () => (
    <div className="grid min-h-dvh">
      <Session
        step={0}
        shown={{
          kind: "card",
          card: props.card ?? card,
          intervals,
          revealed: props.revealed,
          onReveal: noop,
          onRate: noop,
        }}
        done={8}
        left={props.left ?? 10}
        busy={props.rating ?? false}
        unsaved={props.unsaved ?? false}
        markUnsaved={props.markUnsaved ?? false}
        onMark={noop}
        undoMark={props.undo ? { name: props.undo, onUndo: noop } : undefined}
        sourceTitle={props.sourceTitle}
        onEnd={noop}
      />
    </div>
  );
}

const word: VocabContent = {
  word: "thorough",
  translation: "gründlich",
  language: "en",
  translationLanguage: "de",
  accept: [],
  example: "He gave the draft a thorough read.",
  exampleTranslation: "Er hat den Entwurf gründlich gelesen.",
  note: "Say it like *THUH-ruh*. Not to be confused with “through”.",
  sound: null,
  image: null,
};
const wordCard: SessionCard = {
  kind: "word",
  source: "English vocabulary",
  direction: "understand",
  word,
  url: null,
};

function typeStory(
  props: Partial<SessionShown & { kind: "type" }> & { busy?: boolean; unsaved?: boolean },
) {
  const { busy = false, unsaved = false, ...shown } = props;
  return () => (
    <div className="grid min-h-dvh">
      <Session
        step={0}
        shown={{
          kind: "type",
          source: "English vocabulary",
          word: {
            ...word,
            word: "board game",
            translation: "Brettspiel",
            example: "Do you know this board game?",
            exampleTranslation: "Kennst du dieses Brettspiel?",
            note: null,
            sound: null,
            image: null,
          },
          url: null,
          other: null,
          outcome: null,
          onCheck: () => true,
          onGiveUp: noop,
          onContinue: noop,
          ...shown,
        }}
        done={8}
        left={4}
        busy={busy}
        unsaved={unsaved}
        onMark={noop}
        onEnd={noop}
      />
    </div>
  );
}

function listenStory(revealed: boolean, busy = false) {
  return () => (
    <div className="grid min-h-dvh">
      <Session
        step={0}
        shown={{
          kind: "card",
          card: { ...wordCard, listening: true, onPlay: noop } as SessionCard,
          intervals: {
            1: { amount: 1, unit: "min" },
            2: { amount: 3, unit: "d" },
            3: { amount: 8, unit: "d" },
            4: { amount: 20, unit: "d" },
          },
          revealed,
          onReveal: noop,
          onRate: noop,
          onCantListen: noop,
        }}
        done={8}
        left={4}
        busy={busy}
        onMark={noop}
        onEnd={noop}
      />
    </div>
  );
}

/** A word to hear: Play, and a way out for places where it can't be heard (VOC-18, VOC-19). */
export const ListenToWord = listenStory(false);

/** While Can't listen now is being stored. */
export const ListenToWordStoring = listenStory(false, true);

/** Turned over, it is like any other word (VOC-18). */
export const ListenToWordAnswer = listenStory(true);

function speakStory(props: Partial<SessionShown & { kind: "speak" }>, unsaved = false) {
  return () => (
    <div className="grid min-h-dvh">
      <Session
        step={0}
        shown={{
          kind: "speak",
          source: "English vocabulary",
          word: {
            ...word,
            word: "Nice to meet you.",
            translation: "Schön, dich kennenzulernen.",
            example: null,
            exampleTranslation: null,
            note: null,
          },
          url: null,
          status: null,
          firstTime: false,
          heard: null,
          outcome: null,
          intervals,
          onSpeak: noop,
          onStop: noop,
          onGiveUp: noop,
          onCantSpeak: noop,
          onRate: noop,
          onContinue: noop,
          ...props,
        }}
        done={8}
        left={3}
        busy={false}
        unsaved={unsaved}
        onMark={noop}
        onEnd={noop}
      />
    </div>
  );
}

/** A phrase to say, with who turns the voice into text, and a way out (VOC-21, VOC-22). */
export const SayPhrase = speakStory({ firstTime: true });

/** While the browser listens (VOC-21). */
export const SayPhraseListening = speakStory({ status: { kind: "listening" } });

/** Misheard twice: the user rates (VOC-24). */
export const SayPhraseMisheard = speakStory({ heard: "nice to meat you" });

/** The browser couldn't recognize speech: the word comes another way (VOC-22). */
export const InsteadOfSpeaking = story({
  card: { ...wordCard, direction: "produce", speechFailed: true } as SessionCard,
  revealed: false,
});

const quote: SessionQuote = {
  source: "How notablia works",
  text: "As the art of reading (after a certain stage in one's education) is the art of skipping, so the art of being wise is the art of knowing what to overlook.",
  work: { type: "book", title: "The Principles of Psychology", author: "William James" },
  note: "Deciding what *not* to keep is half of note-taking.",
  url: "https://docs.notablia.dev/guide/content/resurfacing-quotes/",
};

function quoteStory(props: { quote?: SessionQuote; busy?: boolean; unsaved?: boolean }) {
  return () => (
    <div className="grid min-h-dvh">
      <Session
        step={0}
        shown={{ kind: "quote", quote: props.quote ?? quote, onFeedback: noop }}
        done={8}
        left={6}
        busy={props.busy ?? false}
        unsaved={props.unsaved ?? false}
        onEnd={noop}
      />
    </div>
  );
}

/** A quote question hides the title in the session header (HOME-23, QUO-4). */
export const SourceQuoteQuestion = () => (
  <div className="grid min-h-dvh">
    <Session
      step={0}
      shown={{
        kind: "question",
        text: quote.text,
        work: quote.work,
        question: { ask: "work", works: ["Meditations", "The Principles of Psychology", "Walden"] },
        onAnswer: noop,
      }}
      done={8}
      left={6}
      busy={false}
      sourceTitle={quote.source}
      onEnd={noop}
    />
  </div>
);

export const OneSource = story({ revealed: false, card: wordCard, sourceTitle: wordCard.source });

/** A quote with Less often, Fine and More often (RES-6). */
export const Quote = quoteStory({});

/** A podcast quote without an author or a note. */
export const PodcastQuote = quoteStory({
  quote: {
    source: "Podcast notes",
    text: "You don't remember what you read. You remember what you recall.",
    work: { type: "podcast", title: "Episode 12: Why we forget", author: null },
    note: null,
    url: null,
  },
});

/** While the feedback is being stored. */
export const StoringFeedback = quoteStory({ busy: true });

/** The first card of a first session (SCH-12). */
export const Front = story({ revealed: false });

/** The next card with a notice and the action to take the previous mark back (SCH-28). */
export const AfterMark = story({ revealed: false, card: wordCard, undo: "seven" });

/** A long name in the line wraps beside **Undo** (SCH-28). */
export const AfterMarkLongName = story({
  revealed: false,
  card: wordCard,
  undo: "to put off until the day after tomorrow what could just as well have been done the day before yesterday, and to call it Donaudampfschifffahrtsgesellschaftskapitän",
});

/** The mark couldn't be stored; the same card and its controls stay (DEV-15). */
export const MarkNotSaved = story({ revealed: true, card: wordCard, markUnsaved: true });

/** Turned over, with the ratings and their intervals (SCH-1, SCH-2). */
export const Answer = story({ revealed: true });

/** A longer explanation with a list and a link. */
export const LongAnswer = story({
  revealed: true,
  left: 3,
  card: {
    kind: "note",
    source: "How notablia works",
    headline: "Rating",
    content: {
      kind: "concept",
      image: null,
      accept: [],
      body: "How well you remembered a card:\n\n- **Again**: forgot\n- **Hard**: with effort\n- **Good**: after a moment\n- **Easy**: at once\n\nSee [Answer and rate](https://docs.notablia.dev/guide/learning/answer-and-rate/) for more.",
    },
    url: "https://docs.notablia.dev/guide/learning/answer-and-rate/",
  },
});

/** A word's flip card: which direction it asks for (VOC-8). */
export const WordFront = story({ revealed: false, card: wordCard });

/** Turned over: the translation, an example and a note (VOC-8). */
export const WordAnswer = story({ revealed: true, card: wordCard });

/** A word to type from its translation (VOC-9). */
export const TypeWord = typeStory({});

/** A right answer, rated Good, with when the word comes back (VOC-11). */
export const TypedRight = typeStory({
  outcome: { right: true, typed: "board game", comesBack: { amount: 4, unit: "d" } },
});

/** A wrong answer, rated Again (VOC-11). */
export const TypedWrong = typeStory({
  outcome: { right: false, typed: "game board", comesBack: { amount: 1, unit: "min" } },
});

/** While the rating is being stored. */
export const Storing = story({ revealed: true, rating: true, left: 1 });

/** The device couldn't store the rating: the card stays and says so (DEV-15). */
export const Unsaved = story({ revealed: true, unsaved: true });

export const UnsavedWord = story({ revealed: true, card: wordCard, unsaved: true });

export const UnsavedTyped = typeStory({ unsaved: true });

export const UnsavedSpoken = speakStory({ status: { kind: "nothing" } }, true);

export const UnsavedFeedback = quoteStory({ unsaved: true });
