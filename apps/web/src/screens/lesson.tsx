import { X } from "lucide-react";
import { useContext, useEffect, useId, useRef } from "react";
import { Card } from "@/components/card";
import { FeedbackButtons } from "@/components/feedback-buttons";
import { Heading } from "@/components/heading";
import { Markdown } from "@/components/markdown";
import { Notice } from "@/components/notice";
import { Picture } from "@/components/picture";
import { ProgressBar } from "@/components/progress-bar";
import { QuoteCard } from "@/components/quote-card";
import { RatingButtons } from "@/components/rating-buttons";
import { MoveFocus } from "@/components/screen";
import { Text } from "@/components/text";
import { Button } from "@/components/ui/button";
import type { LoadedPicture } from "@/lib/pictures";
import { messages } from "@/messages/en";
import { useAnswerKeys } from "./answer-keys";
import { RecallCard, type SessionCard, type SessionQuote, type SessionShown } from "./session";

/**
 * A lesson's step: text to read, an exercise as a session shows it, or, in a
 * lesson read again, an exercise with its answer shown at once (CRS-7,
 * CRS-11). A lesson's words are flip cards, never typed or said (VOC-5).
 */
export type LessonShown =
  | {
      kind: "text";
      body: string;
      /** The picture above the text, or its description while it isn't on the device (MEDIA-10). */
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
  const { unsaved = false } = props;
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
  useAnswerKeys(answered, busy, show);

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
    target.current?.focus();
  }, [step, revealed, shown.kind, moveFocus, unsaved, busy]);

  const which = [m.which(number, lessons), repeat && m.onceMore, reading && m.readingAgain]
    .filter(Boolean)
    .join(" · ");

  return (
    <div className="mx-auto flex w-full max-w-lg flex-col gap-4">
      <header className="flex min-h-14 items-center gap-3">
        <Button variant="icon" aria-label={m.leave} onClick={onLeave}>
          <X aria-hidden="true" className="size-6" />
        </Button>
        <div className="grid flex-1 gap-1.5">
          <div aria-live="polite">
            <Text tone="muted" size="sm">
              {which}
            </Text>
          </div>
          <ProgressBar
            done={done}
            total={steps}
            label={m.stepsDone}
            valueText={m.steps(done, steps)}
          />
        </div>
      </header>
      {shown.kind === "text" && (
        <>
          <Card className="flex-1 content-start gap-3 px-5 py-6">
            <Heading level={1} hidden>
              {title}
            </Heading>
            <div aria-live="polite" className="grid gap-3">
              {shown.image && <Picture {...shown.image} size="large" />}
              <Markdown>{shown.body}</Markdown>
            </div>
            {notice && <Notice>{notice}</Notice>}
          </Card>
          <Button ref={next} variant="primary" className="w-full" onClick={shown.onContinue}>
            {m.continue}
          </Button>
        </>
      )}
      {shown.kind === "read" && (
        <>
          {shown.content.kind === "card" ? (
            <RecallCard card={shown.content.card} revealed notice={notice} />
          ) : (
            <QuoteCard {...shown.content.quote} notice={notice} />
          )}
          <Button ref={next} variant="primary" className="w-full" onClick={shown.onContinue}>
            {m.continue}
          </Button>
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
            <Button
              ref={show}
              variant="primary"
              className="w-full"
              aria-describedby={promptId}
              onClick={shown.onReveal}
            >
              {messages.session.showAnswer}
            </Button>
          )}
        </>
      )}
    </div>
  );
}
