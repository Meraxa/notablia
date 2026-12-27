import { useContext, useEffect, useId, useRef } from "react";
import { FeedbackButtons } from "@/components/feedback-buttons";
import { Heading } from "@/components/heading";
import { LearnFrame } from "@/components/learn-frame";
import { LearningCard } from "@/components/learning-card";
import { MainButton } from "@/components/main-button";
import { Markdown } from "@/components/markdown";
import { Notice } from "@/components/notice";
import { Picture } from "@/components/picture";
import { ProgressBar } from "@/components/progress-bar";
import { QuoteCard } from "@/components/quote-card";
import { RatingButtons } from "@/components/rating-buttons";
import { MoveFocus } from "@/components/screen";
import { Text } from "@/components/text";
import type { LoadedPicture } from "@/lib/pictures";
import { useEnter } from "@/lib/use-enter";
import { messages } from "@/messages/en";
import { useAnswerKeys } from "./answer-keys";
import {
  RecallCard,
  type SessionCard,
  type SessionQuote,
  type SessionShown,
  showsDiagram,
} from "./session";

/**
 * A lesson's step: text to read, an exercise as a session shows it, or, in a
 * lesson read again, an exercise with its answer shown at once (CRS-7,
 * CRS-11). A lesson's words are flip cards, never typed or said (VOC-5).
 */
export type LessonShown =
  | {
      kind: "text";
      body: string;
      /** The picture beside the text, or its description while it isn't on the device (MEDIA-10). */
      image?: { picture: LoadedPicture | null; alt: string } | null;
      onContinue: () => void;
    }
  | {
      kind: "read";
      content: { kind: "card"; card: SessionCard } | { kind: "quote"; quote: SessionQuote };
      onContinue: () => void;
    }
  | Exclude<SessionShown, { kind: "type" | "answer" | "order" | "match" | "speak" }>;

type LessonProps = {
  /** The lesson's title, the page's heading for screen readers on a text step. */
  title: string;
  /** Counts the steps shown so far; a new step is a new one, even the same exercise again. */
  step: number;
  /** The lesson's number in its course, and how many lessons it has. */
  number: number;
  lessons: number;
  /** Steps done, and all steps, missed exercises added at the end included (CRS-8). */
  done: number;
  steps: number;
  /** The step is a missed exercise, shown once more (CRS-8). */
  repeat: boolean;
  /** A finished lesson read again (CRS-11). */
  reading: boolean;
  shown: LessonShown;
  busy: boolean;
  /** Something stands over the page, such as the question before leaving, so its keys are off. */
  covered?: boolean;
  /** The lesson couldn't be stored: its last step says so and is done again (DEV-15). */
  unsaved?: boolean;
  onLeave: () => void;
};

/**
 * A lesson, full-screen (CRS-7): **Leave lesson**, which lesson it is and a
 * bar of the steps done, then one step: a text with **Continue**, or an
 * exercise with the session's card or quote, ratings or feedback and keys.
 * Focus moves to each step's main action.
 */
export function Lesson(props: LessonProps) {
  const { title, step, number, lessons, done, steps, repeat, reading, shown, busy, onLeave } =
    props;
  const { unsaved = false, covered = false } = props;
  const m = messages.lesson;
  const notice = unsaved ? m.unsaved : null;
  const next = useRef<HTMLButtonElement>(null);
  const show = useRef<HTMLButtonElement>(null);
  const good = useRef<HTMLButtonElement>(null);
  const fine = useRef<HTMLButtonElement>(null);
  const promptId = useId();
  const moveFocus = useContext(MoveFocus);
  const shownStep = useRef<number | null>(null);
  const wasBusy = useRef(busy);
  const revealed = shown.kind === "card" && shown.revealed;
  const answered = shown.kind === "card" || shown.kind === "quote" ? shown : null;
  useAnswerKeys(covered ? null : answered, busy, show);
  const toRead = shown.kind === "text" || shown.kind === "read" ? shown.onContinue : null;
  useEnter(covered || busy ? null : toRead);

  // As in a session: the buttons below a high diagram would scroll it out of view (DIA-13).
  const high = shown.kind === "card" && showsDiagram(shown.card);

  // Not on the first step of a page that didn't open from another one, such as a story.
  useEffect(() => {
    const opened = shownStep.current !== null || moveFocus;
    shownStep.current = step;
    // Also when the lesson couldn't be stored: its buttons were off meanwhile (DEV-15).
    const again = unsaved && wasBusy.current && !busy;
    wasBusy.current = busy;
    if ((!opened && !again) || busy) return;
    const target =
      shown.kind === "quote" ? fine : shown.kind === "card" ? (revealed ? good : show) : next;
    target.current?.focus({ preventScroll: high });
  }, [step, revealed, shown.kind, high, moveFocus, unsaved, busy]);

  const which = [m.which(number, lessons), repeat && m.onceMore, reading && m.readingAgain]
    .filter(Boolean)
    .join(" · ");

  return (
    <LearnFrame
      leave={m.leave}
      onLeave={onLeave}
      progress={
        <ProgressBar
          done={done}
          total={steps}
          label={m.stepsDone}
          valueText={m.steps(done, steps)}
        />
      }
      state={<Text tone="muted">{which}</Text>}
    >
      {shown.kind === "text" && (
        <>
          <LearningCard>
            <Heading level={1} hidden>
              {title}
            </Heading>
            <div
              aria-live="polite"
              className={
                shown.image
                  ? "grid items-start gap-3 lg:grid-cols-2 lg:gap-10"
                  : "mx-auto w-full max-w-lg"
              }
            >
              {shown.image && <Picture {...shown.image} size="large" />}
              <Markdown>{shown.body}</Markdown>
            </div>
            {notice && <Notice>{notice}</Notice>}
          </LearningCard>
          <MainButton ref={next} shortcut={messages.keys.enter} onClick={shown.onContinue}>
            {m.continue}
          </MainButton>
        </>
      )}
      {shown.kind === "read" && (
        <>
          {shown.content.kind === "card" ? (
            <RecallCard card={shown.content.card} revealed notice={notice} />
          ) : (
            <QuoteCard {...shown.content.quote} notice={notice} />
          )}
          <MainButton ref={next} shortcut={messages.keys.enter} onClick={shown.onContinue}>
            {m.continue}
          </MainButton>
        </>
      )}
      {shown.kind === "quote" && (
        <>
          <QuoteCard {...shown.quote} notice={notice} />
          <FeedbackButtons onFeedback={shown.onFeedback} disabled={busy} fineRef={fine} />
        </>
      )}
      {shown.kind === "card" && (
        <>
          <RecallCard
            card={shown.card}
            revealed={shown.revealed}
            promptId={promptId}
            notice={notice}
          />
          {shown.revealed ? (
            <RatingButtons
              intervals={shown.intervals}
              onRate={shown.onRate}
              disabled={busy}
              goodRef={good}
            />
          ) : (
            <MainButton
              ref={show}
              shortcut={messages.keys.space}
              aria-describedby={promptId}
              onClick={shown.onReveal}
            >
              {messages.session.showAnswer}
            </MainButton>
          )}
        </>
      )}
    </LearnFrame>
  );
}
