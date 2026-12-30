import type { Direction, Feedback, Interval, Rating } from "@notablia/scheduler";
import { type RefObject, useContext, useEffect, useId, useRef } from "react";
import { AnswerCard, type AnswerCardProps } from "@/components/answer-card";
import type { AskedCardProps, AskedContent } from "@/components/asked-card";
import { FeedbackButtons } from "@/components/feedback-buttons";
import { FillCard } from "@/components/fill-card";
import { FlipCard } from "@/components/flip-card";
import { Key } from "@/components/key";
import { LearnFrame } from "@/components/learn-frame";
import { MainButton } from "@/components/main-button";
import { MatchCard } from "@/components/match-card";
import { Notice } from "@/components/notice";
import { OrderCard } from "@/components/order-card";
import { ProgressBar } from "@/components/progress-bar";
import { QuoteCard, type QuoteCardProps } from "@/components/quote-card";
import { QuoteQuestionCard, type QuoteQuestionProps } from "@/components/quote-question";
import { RatingButtons } from "@/components/rating-buttons";
import { MoveFocus } from "@/components/screen";
import { SpeakCard, type SpeakCardProps } from "@/components/speak-card";
import { Text } from "@/components/text";
import { TypeCard } from "@/components/type-card";
import { Button } from "@/components/ui/button";
import { noteId, WordCard, type WordOutcome } from "@/components/word-card";
import type { NoteShown, VocabContent } from "@/kinds";
import type { ComparisonShown } from "@/kinds/comparison";
import type { DiagramShown } from "@/kinds/diagram";
import type { ListShown } from "@/kinds/list";
import type { OtherWord } from "@/kinds/vocab/answers";
import type { LoadedPicture } from "@/lib/pictures";
import { isMac } from "@/lib/platform";
import { messages } from "@/messages/en";
import { useAnswerKeys } from "./answer-keys";

/** A card to recall: an item from notes by its headline (EX-3), or one side of a word (VOC-8). */
export type SessionCard =
  | {
      kind: "note";
      source: string;
      /** A concept's term, a command's task, or the title of a list or a comparison. */
      headline: string;
      content: NoteShown;
      /** A concept's picture; null while it has none on the device (MEDIA-10). */
      picture?: LoadedPicture | null;
      url: string | null;
    }
  | {
      kind: "word";
      source: string;
      direction: Direction;
      word: VocabContent;
      url: string | null;
      /** Plays the word; null while it has no sound on the device (VOC-17). */
      onPlay?: (() => void) | null;
      /** The word's picture (VOC-29); null while it has none on the device. */
      picture?: LoadedPicture | null;
      /** The word is heard, not shown, until the card is turned over (VOC-18). */
      listening?: boolean;
      /** The word was to be said, but the browser couldn't recognize speech (VOC-22). */
      speechFailed?: boolean;
    };

export type SessionQuote = Omit<QuoteCardProps, "notice" | "ids">;

/** A list, a comparison or a diagram to answer by choosing; each `attempt` starts over (DEV-15). */
type AskedShown<Content extends AskedContent> = Omit<
  AskedCardProps<Content>,
  "busy" | "notice" | "choiceRef" | "continueRef"
>;

/**
 * What the session shows: a card to recall and rate, an answer to type, a word
 * to say, a list to put in order or to match, a diagram to fill in, a quote that starts with a question, or a quote to read and answer.
 */
export type SessionShown =
  | {
      kind: "card";
      card: SessionCard;
      intervals: Record<Rating, Interval>;
      revealed: boolean;
      onReveal: () => void;
      /** A listening card: practises the word another way (VOC-19). */
      onCantListen?: (() => void) | null;
      onRate: (rating: Rating) => void;
    }
  | {
      kind: "type";
      source: string;
      word: VocabContent;
      url: string | null;
      /** Another word that is right too, typed just before (VOC-12). */
      other: OtherWord | null;
      /** The word was to be said, but the browser couldn't recognize speech (VOC-22). */
      speechFailed?: boolean;
      /** How the answer went and when the card comes back; null while it is asked (VOC-11). */
      outcome: (WordOutcome & { comesBack: Interval }) | null;
      /** Checks the answer; false when the user tries again. */
      onCheck: (typed: string) => boolean;
      onGiveUp: () => void;
      onContinue: () => void;
      /** Plays the word; null while it has no sound on the device (VOC-17). */
      onPlay?: (() => void) | null;
      /** The word's picture (VOC-29); null while it has none on the device. */
      picture?: LoadedPicture | null;
    }
  | ({ kind: "answer" } & Omit<
      AnswerCardProps,
      "busy" | "notice" | "fieldRef" | "goodRef" | "continueRef"
    >)
  | ({ kind: "order"; attempt: number } & AskedShown<ListShown>)
  | ({ kind: "match"; attempt: number } & AskedShown<ListShown | ComparisonShown>)
  | ({ kind: "fill"; attempt: number } & AskedShown<DiagramShown>)
  | ({ kind: "speak" } & Omit<
      SpeakCardProps,
      "busy" | "notice" | "speakRef" | "stopRef" | "goodRef" | "continueRef"
    >)
  | ({ kind: "question" } & Omit<QuoteQuestionProps, "notice" | "choiceRef" | "fieldRef">)
  | { kind: "quote"; quote: SessionQuote; onFeedback: (feedback: Feedback) => void };

/** Whether the card shows a diagram, which can be as high as the window. */
export const showsDiagram = (card: SessionCard) =>
  card.kind === "note" && card.content.kind === "diagram";

/**
 * The flip card of an item from notes or of a word. `promptId` is the ID of the part that
 * asks: it describes **Show answer**, so that screen readers read it when the
 * card replaces one of another kind, whose live region is gone.
 */
export function RecallCard({
  card,
  revealed,
  promptId,
  notice = null,
}: {
  card: SessionCard;
  revealed: boolean;
  promptId?: string;
  notice?: string | null;
}) {
  return card.kind === "note" ? (
    <FlipCard {...card} revealed={revealed} promptId={promptId} notice={notice} />
  ) : (
    <WordCard {...card} revealed={revealed} promptId={promptId} notice={notice} />
  );
}

/**
 * How long a card ignores what was meant for the one before: taps and keys
 * once the browser stopped listening, where **Stop** was (VOC-21), and clicks
 * on **Never ask again**, where another button was (SCH-25).
 */
export const SETTLE_MS = 500;

type SessionProps = {
  /** Counts the cards shown so far; a new step is a new card, even the same one again. */
  step: number;
  shown: SessionShown;
  /** Cards answered in this session, those that came back included (SCH-17). */
  done: number;
  /** Cards left in this session (SCH-12). */
  left: number;
  /** A rating or feedback is being stored. */
  busy: boolean;
  /** The last answer couldn't be stored: the card says so and is answered again (DEV-15). */
  unsaved?: boolean;
  /** The last mark or its **Undo** couldn't be stored (DEV-15). */
  markUnsaved?: boolean;
  /** **Never ask again**; undefined on a quote (SCH-25). */
  onMark?: (() => void) | undefined;
  /** The item marked last, until the next card is answered (SCH-28). */
  undoMark?: { name: string; lang?: string; onUndo: () => void } | undefined;
  sourceTitle?: string;
  onEnd: () => void;
};

/**
 * A session, full-screen: **End session** and how many cards are left, then
 * a flip card with **Show answer** or the ratings (SCH-1, SCH-12, SCH-14), a
 * word, a command or a term to type (VOC-9, EX-5), a list to put in order or to
 * match (EX-10, EX-11), a word to say (VOC-21), a word to hear with **Can't
 * listen now** (VOC-18), or a quote with **Less often**, **Fine** and **More
 * often** (RES-6). The space bar shows the answer, the keys 1 to 4 rate and
 * the keys 1 to 3 answer a quote. Focus moves to **Show answer** for each
 * card, to **Good** once it is turned over, to the field of an answer to type
 * or to the first choice, and to **Continue** once it is checked, to **Speak** and **Stop** for a word
 * to say, and to **Fine** for a quote.
 */
export function Session({
  step,
  shown,
  done,
  left,
  busy,
  unsaved = false,
  markUnsaved = false,
  onMark,
  undoMark,
  sourceTitle,
  onEnd,
}: SessionProps) {
  const m = messages.session;
  const notice = markUnsaved ? m.markUnsaved : unsaved ? m.unsaved : null;
  const mac = isMac();
  // The name has a language of its own, apart from the sentence around it.
  const [before, after] = m.wontBeAsked("\n").split("\n");
  const show = useRef<HTMLButtonElement>(null);
  const good = useRef<HTMLButtonElement>(null);
  const fine = useRef<HTMLButtonElement>(null);
  const field = useRef<HTMLInputElement>(null);
  const choice = useRef<HTMLButtonElement>(null);
  const speak = useRef<HTMLButtonElement>(null);
  const stop = useRef<HTMLButtonElement>(null);
  const next = useRef<HTMLButtonElement>(null);
  const mark = useRef<HTMLButtonElement>(null);
  const undo = useRef<HTMLButtonElement>(null);
  const line = useRef<HTMLDivElement>(null);
  const promptId = useId();
  const quoteId = useId();
  const moveFocus = useContext(MoveFocus);
  const shownStep = useRef<number | null>(null);
  const newSince = useRef(Number.NEGATIVE_INFINITY);

  /** The control most users need next. */
  let main: RefObject<HTMLElement | null> = fine;
  if (shown.kind === "card") main = shown.revealed ? good : show;
  else if (shown.kind === "question") main = shown.question.ask === "work" ? choice : field;
  else if (shown.kind !== "quote" && shown.outcome) main = next;
  else if (shown.kind === "type") main = field;
  else if (shown.kind === "order" || shown.kind === "match" || shown.kind === "fill") main = choice;
  else if (shown.kind === "answer") main = shown.typed === null ? field : good;
  else if (shown.kind === "speak") {
    if (shown.heard !== null) main = good;
    else main = shown.status?.kind === "listening" ? stop : speak;
  }

  // The buttons below a high diagram would scroll it out of view (DIA-13).
  const high = shown.kind === "fill" || (shown.kind === "card" && showsDiagram(shown.card));

  // Not on the first card of a page that didn't open from another one, such as a story.
  useEffect(() => {
    const opened = shownStep.current !== null || moveFocus;
    if (shownStep.current !== step) newSince.current = performance.now();
    shownStep.current = step;
    if (opened) main.current?.focus({ preventScroll: high });
  }, [step, main, high, moveFocus]);

  // The buttons are off while an answer is stored, which takes the focus from
  // them; when it couldn't be stored, the same card needs it back (DEV-15).
  // **Never ask again** and **Undo** keep it, to try the same again.
  const wasBusy = useRef(busy);
  useEffect(() => {
    const at = document.activeElement;
    const stays = at !== null && (at === mark.current || at === undo.current);
    if (notice && wasBusy.current && !busy && !stays) main.current?.focus({ preventScroll: high });
    wasBusy.current = busy;
  }, [notice, busy, main, high]);

  // Without the line, a card that went looks like nothing happened (SCH-28).
  // The control most users need next stays in view, and so does the start of a
  // card higher than the window.
  const marked = undoMark?.name;
  useEffect(() => {
    if (marked === undefined || shownStep.current !== step) return;
    const card = line.current?.parentElement?.querySelector("section")?.getBoundingClientRect();
    const down = (line.current?.getBoundingClientRect().bottom ?? 0) - window.innerHeight;
    if (!card || down <= 0) return;
    if ((main.current?.getBoundingClientRect().top ?? 0) < down) return;
    if (card.height > window.innerHeight && card.top >= 0 && card.top < down) return;
    line.current?.scrollIntoView({ block: "nearest" });
  }, [marked, step, main]);

  useAnswerKeys(shown, busy, show, onMark);

  // After a question, screen readers read how it went and what was right with **Fine** (QUO-7).
  const ids = { outcome: `${quoteId}-outcome`, text: `${quoteId}-text`, work: `${quoteId}-work` };
  const asked = shown.kind === "quote" ? shown.quote.outcome?.ask : undefined;

  return (
    <LearnFrame
      title={sourceTitle ? { name: sourceTitle, hidden: shown.kind === "question" } : undefined}
      leave={m.endSession}
      onLeave={onEnd}
      progress={
        <ProgressBar
          done={done}
          total={done + left}
          label={m.cardsDone}
          valueText={m.cards(done, done + left)}
        />
      }
      state={<Text tone="muted">{m.left(left)}</Text>}
    >
      {shown.kind === "quote" && (
        <>
          <QuoteCard {...shown.quote} ids={ids} notice={notice} />
          <FeedbackButtons
            onFeedback={shown.onFeedback}
            disabled={busy}
            fineRef={fine}
            describedBy={asked && `${ids.outcome} ${asked === "work" ? ids.work : ids.text}`}
          />
        </>
      )}
      {shown.kind === "question" && (
        <QuoteQuestionCard
          key={step}
          {...shown}
          notice={notice}
          choiceRef={choice}
          fieldRef={field}
        />
      )}
      {shown.kind === "type" && (
        // A new card starts with an empty field.
        <TypeCard
          key={step}
          source={shown.source}
          word={shown.word}
          url={shown.url}
          other={shown.other}
          speechFailed={shown.speechFailed}
          notice={notice}
          outcome={shown.outcome}
          busy={busy}
          onCheck={shown.onCheck}
          onGiveUp={shown.onGiveUp}
          onContinue={shown.onContinue}
          onPlay={shown.onPlay}
          picture={shown.picture}
          fieldRef={field}
          continueRef={next}
        />
      )}
      {shown.kind === "answer" && (
        <AnswerCard
          key={step}
          {...shown}
          notice={notice}
          busy={busy}
          fieldRef={field}
          goodRef={good}
          continueRef={next}
        />
      )}
      {shown.kind === "order" && (
        <OrderCard
          key={`${step} ${shown.attempt}`}
          {...shown}
          notice={notice}
          busy={busy}
          choiceRef={choice}
          continueRef={next}
        />
      )}
      {shown.kind === "match" && (
        <MatchCard
          key={`${step} ${shown.attempt}`}
          {...shown}
          notice={notice}
          busy={busy}
          choiceRef={choice}
          continueRef={next}
        />
      )}
      {shown.kind === "fill" && (
        <FillCard
          key={`${step} ${shown.attempt}`}
          {...shown}
          notice={notice}
          busy={busy}
          choiceRef={choice}
          continueRef={next}
        />
      )}
      {shown.kind === "speak" && (
        <SpeakCard
          {...shown}
          notice={notice}
          busy={busy}
          speakRef={speak}
          stopRef={stop}
          goodRef={good}
          continueRef={next}
        />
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
            <div className="grid gap-2">
              <MainButton
                ref={show}
                shortcut={messages.keys.space}
                aria-describedby={
                  shown.card.kind === "word" && shown.card.speechFailed
                    ? `${promptId} ${noteId(promptId)}`
                    : promptId
                }
                onClick={shown.onReveal}
              >
                {m.showAnswer}
              </MainButton>
              {shown.onCantListen && (
                <Button
                  variant="quiet"
                  className="lg:mx-auto"
                  aria-disabled={busy || undefined}
                  onClick={shown.onCantListen}
                >
                  {messages.word.cantListen}
                </Button>
              )}
            </div>
          )}
        </>
      )}
      {onMark && (
        <Button
          ref={mark}
          variant="quiet"
          className="mx-auto"
          aria-keyshortcuts={mac ? "Meta+Enter" : "Control+Enter"}
          aria-disabled={busy || undefined}
          onClick={() => {
            if (performance.now() - newSince.current >= SETTLE_MS) onMark();
          }}
        >
          {m.neverAskAgain}
          <Key>{mac ? messages.keys.cmdEnter : messages.keys.ctrlEnter}</Key>
        </Button>
      )}
      <Notice
        ref={line}
        action={
          undoMark ? (
            <Button
              ref={undo}
              variant="quiet"
              aria-disabled={busy || undefined}
              onClick={undoMark.onUndo}
            >
              {m.undo}
            </Button>
          ) : null
        }
      >
        {undoMark && (
          <>
            {before}
            <span lang={undoMark.lang}>{undoMark.name}</span>
            {after}
          </>
        )}
      </Notice>
    </LearnFrame>
  );
}
