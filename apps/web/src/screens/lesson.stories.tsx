import type { Interval, Rating } from "@notablia/scheduler";
import { useState } from "react";
import { LeaveLessonDialog } from "@/components/leave-lesson-dialog";
import { PRINT_ALT, PRINT_PICTURE } from "@/components/picture.sample";
import { Lesson, type LessonShown } from "./lesson";
import type { SessionCard, SessionQuote } from "./session";

export default { title: "Screens / Lesson" };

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
const quote: SessionQuote = {
  source: "How notablia works",
  text: "You don't remember what you read. You remember what you recall.",
  work: { type: "podcast", title: "Episode 12: Why we forget", author: null },
  note: null,
  url: null,
};
const intervals: Record<Rating, Interval> = {
  1: { amount: 1, unit: "min" },
  2: { amount: 6, unit: "min" },
  3: { amount: 10, unit: "min" },
  4: { amount: 4, unit: "d" },
};
const text =
  "notablia brings back what you learn **just before you would forget it**.\n\nEach time you remember an item, it comes back a little later. Each time you forget it, it comes back sooner.";

type Options = {
  shown: LessonShown;
  done?: number;
  steps?: number;
  repeat?: boolean;
  reading?: boolean;
  unsaved?: boolean;
};

// As in the app, the lesson fills the height of the page.
function story(options: Options) {
  const { shown, done = 2, steps = 6, repeat = false, reading = false, unsaved = false } = options;
  return () => (
    <div className="grid min-h-dvh">
      <Lesson
        title="Sessions and ratings"
        step={0}
        number={3}
        lessons={12}
        done={done}
        steps={steps}
        repeat={repeat}
        reading={reading}
        shown={shown}
        busy={false}
        unsaved={unsaved}
        onLeave={noop}
      />
    </div>
  );
}

/** A text step with Continue (CRS-7). */
export const Text = story({ shown: { kind: "text", body: text, onContinue: noop }, done: 0 });

const painting =
  "In Hokusai's best-known print, **Mount Fuji** is the smallest thing in the picture. The eye goes to the wave first, and finds the mountain in its hollow.";

/** A text step with a picture beside the text. */
export const TextWithPicture = story({
  shown: {
    kind: "text",
    body: painting,
    image: { picture: PRINT_PICTURE, alt: PRINT_ALT },
    onContinue: noop,
  },
  done: 1,
});

/** The picture isn't on the device yet: its description (MEDIA-10). */
export const TextWithoutItsPicture = story({
  shown: {
    kind: "text",
    body: painting,
    image: { picture: null, alt: PRINT_ALT },
    onContinue: noop,
  },
  done: 1,
});

/** An exercise: the card to recall, as in a session. */
export const Exercise = story({
  shown: { kind: "card", card, intervals, revealed: false, onReveal: noop, onRate: noop },
});

/** The exercise turned over, with the ratings. */
export const Ratings = story({
  shown: { kind: "card", card, intervals, revealed: true, onReveal: noop, onRate: noop },
});

/** A quote with its feedback. */
export const Quote = story({ shown: { kind: "quote", quote, onFeedback: noop }, done: 4 });

/** A missed exercise, once more after the last step; the bar grew by one (CRS-8). */
export const OnceMore = story({
  shown: { kind: "card", card, intervals, revealed: false, onReveal: noop, onRate: noop },
  done: 6,
  steps: 7,
  repeat: true,
});

/** A finished lesson read again: the answer at once, with Continue (CRS-11). */
export const ReadingAgain = story({
  shown: { kind: "read", content: { kind: "card", card }, onContinue: noop },
  reading: true,
});

/** The device couldn't store the lesson: its last step stays and says so (DEV-15). */
export const Unsaved = story({
  shown: { kind: "text", body: text, onContinue: noop },
  done: 5,
  unsaved: true,
});

export const UnsavedExercise = story({
  shown: { kind: "card", card, intervals, revealed: true, onReveal: noop, onRate: noop },
  done: 5,
  unsaved: true,
});

/** Leave lesson asks first (CRS-10). */
export const Leaving = () => {
  const [open, setOpen] = useState(true);
  return (
    <div className="grid min-h-dvh">
      <Lesson
        title="Sessions and ratings"
        step={0}
        number={3}
        lessons={12}
        done={1}
        steps={6}
        repeat={false}
        reading={false}
        shown={{ kind: "text", body: text, onContinue: noop }}
        busy={false}
        onLeave={() => setOpen(true)}
      />
      <LeaveLessonDialog open={open} onOpenChange={setOpen} onLeave={noop} />
    </div>
  );
};
