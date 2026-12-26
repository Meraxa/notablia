import type { Direction, Feedback, Interval, Rating } from "@notablia/scheduler";
import { X } from "lucide-react";
import { useContext, useEffect, useId, useRef } from "react";
import { FeedbackButtons } from "@/components/feedback-buttons";
import { FlipCard } from "@/components/flip-card";
import { QuoteCard } from "@/components/quote-card";
import { RatingButtons } from "@/components/rating-buttons";
import { MoveFocus } from "@/components/screen";
import { Text } from "@/components/text";
import { TypeCard } from "@/components/type-card";
import { Button } from "@/components/ui/button";
import { WordCard, type WordOutcome } from "@/components/word-card";
import type { VocabContent } from "@/kinds";
import type { OtherWord } from "@/kinds/vocab/typed";
import { messages } from "@/messages/en";
import { useAnswerKeys } from "./answer-keys";

/** A card to recall: a concept's term, or one side of a word (VOC-8). */
export type SessionCard =
  | { kind: "concept"; source: string; term: string; body: string; url: string | null }
  | {
      kind: "word";
      source: string;
      direction: Direction;
      word: VocabContent;
      url: string | null;
      /** Plays the word; null while it has no sound on the device (VOC-17). */
      onPlay?: (() => void) | null;
      /** The word is heard, not shown, until the card is turned over (VOC-18). */
      listening?: boolean;
    };

export interface SessionQuote {
  source: string;
  text: string;
  work: { type: "book" | "podcast"; title: string; author: string | null };
  note: string | null;
  url: string | null;
}

/** What the session shows: a card to recall and rate, a word to type, or a quote to read and answer. */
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
      /** How the answer went and when the card comes back; null while it is asked (VOC-11). */
      outcome: (WordOutcome & { comesBack: Interval }) | null;
      /** Checks the answer; false when the user tries again. */
      onCheck: (typed: string) => boolean;
      onGiveUp: () => void;
      onContinue: () => void;
      /** Plays the word; null while it has no sound on the device (VOC-17). */
      onPlay?: (() => void) | null;
    }
  | { kind: "quote"; quote: SessionQuote; onFeedback: (feedback: Feedback) => void };

/**
 * The flip card of a concept or a word. `promptId` is the ID of the part that
 * asks: it describes **Show answer**, so that screen readers read it when the
 * card replaces one of another kind, whose live region is gone.
 */
export function RecallCard({
  card,
  revealed,
  promptId,
}: {
  card: SessionCard;
  revealed: boolean;
  promptId?: string;
}) {
  return card.kind === "concept" ? (
    <FlipCard {...card} revealed={revealed} promptId={promptId} />
  ) : (
    <WordCard {...card} revealed={revealed} promptId={promptId} />
  );
}

type SessionProps = {
  /** Counts the cards shown so far; a new step is a new card, even the same one again. */
  step: number;
  shown: SessionShown;
  /** Cards left in this session (SCH-12). */
  left: number;
  /** A rating or feedback is being stored. */
  busy: boolean;
  onEnd: () => void;
};

/**
 * A session, full-screen: **End session** and how many cards are left, then
 * a flip card with **Show answer** or the ratings (SCH-1, SCH-12, SCH-14), a
 * word to type (VOC-9), a word to hear with **Can't listen now** (VOC-18), or a quote with **Less often**, **Fine** and **More
 * often** (RES-6). The space bar shows the answer, the keys 1 to 4 rate and
 * the keys 1 to 3 answer a quote. Focus moves to **Show answer** for each
 * card, to **Good** once it is turned over, to the field of a word to type
 * and to **Continue** once it is checked, and to **Fine** for a quote.
 */
export function Session({ step, shown, left, busy, onEnd }: SessionProps) {
  const m = messages.session;
  const show = useRef<HTMLButtonElement>(null);
  const good = useRef<HTMLButtonElement>(null);
  const fine = useRef<HTMLButtonElement>(null);
  const field = useRef<HTMLInputElement>(null);
  const next = useRef<HTMLButtonElement>(null);
  const promptId = useId();
  const moveFocus = useContext(MoveFocus);
  const shownStep = useRef<number | null>(null);
  const revealed =
    (shown.kind === "card" && shown.revealed) || (shown.kind === "type" && shown.outcome !== null);

  // Not on the first card of a page that didn't open from another one, such as a story.
  useEffect(() => {
    const opened = shownStep.current !== null || moveFocus;
    shownStep.current = step;
    if (!opened) return;
    const [asking, answered] = {
      quote: [fine, fine],
      card: [show, good],
      type: [field, next],
    }[shown.kind];
    (revealed ? answered : asking)?.current?.focus();
  }, [step, revealed, shown.kind, moveFocus]);

  useAnswerKeys(shown, busy, show);

  return (
    <div className="mx-auto flex w-full max-w-lg flex-col gap-4">
      <header className="flex min-h-14 items-center justify-between gap-2">
        <Button variant="icon" aria-label={m.endSession} onClick={onEnd}>
          <X aria-hidden="true" className="size-6" />
        </Button>
        <div aria-live="polite">
          <Text tone="muted">{m.left(left)}</Text>
        </div>
      </header>
      {shown.kind === "quote" && (
        <>
          <QuoteCard {...shown.quote} />
          <FeedbackButtons onFeedback={shown.onFeedback} disabled={busy} fineRef={fine} />
        </>
      )}
      {shown.kind === "type" && (
        // A new card starts with an empty field.
        <TypeCard
          key={step}
          source={shown.source}
          word={shown.word}
          url={shown.url}
          other={shown.other}
          outcome={shown.outcome}
          busy={busy}
          onCheck={shown.onCheck}
          onGiveUp={shown.onGiveUp}
          onContinue={shown.onContinue}
          onPlay={shown.onPlay}
          fieldRef={field}
          continueRef={next}
        />
      )}
      {shown.kind === "card" && (
        <>
          <RecallCard card={shown.card} revealed={shown.revealed} promptId={promptId} />
          {shown.revealed ? (
            <RatingButtons
              intervals={shown.intervals}
              onRate={shown.onRate}
              disabled={busy}
              goodRef={good}
            />
          ) : (
            <div className="grid gap-2">
              <Button
                ref={show}
                variant="primary"
                className="w-full"
                aria-describedby={promptId}
                onClick={shown.onReveal}
              >
                {m.showAnswer}
              </Button>
              {shown.onCantListen && (
                <Button
                  variant="quiet"
                  className="w-full"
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
    </div>
  );
}
