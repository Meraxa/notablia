import type { Feedback, Interval, Rating } from "@notablia/scheduler";
import { X } from "lucide-react";
import { useContext, useEffect, useRef } from "react";
import { FEEDBACK, FeedbackButtons } from "@/components/feedback-buttons";
import { FlipCard } from "@/components/flip-card";
import { QuoteCard } from "@/components/quote-card";
import { RatingButtons } from "@/components/rating-buttons";
import { MoveFocus } from "@/components/screen";
import { Text } from "@/components/text";
import { Button } from "@/components/ui/button";
import { messages } from "@/messages/en";

export interface SessionCard {
  source: string;
  term: string;
  body: string;
  url: string | null;
}

export interface SessionQuote {
  source: string;
  text: string;
  work: { type: "book" | "podcast"; title: string; author: string | null };
  note: string | null;
  url: string | null;
}

/** What the session shows: a card to recall and rate, or a quote to read and answer. */
export type SessionShown =
  | {
      kind: "card";
      card: SessionCard;
      intervals: Record<Rating, Interval>;
      revealed: boolean;
      onReveal: () => void;
      onRate: (rating: Rating) => void;
    }
  | { kind: "quote"; quote: SessionQuote; onFeedback: (feedback: Feedback) => void };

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

const RATING_KEYS: Record<string, Rating> = { "1": 1, "2": 2, "3": 3, "4": 4 };

/**
 * A session, full-screen: **End session** and how many cards are left, then
 * a flip card with **Show answer** or the ratings (SCH-1, SCH-12, SCH-14), or
 * a quote with **Less often**, **Fine** and **More often** (RES-6). The space
 * bar shows the answer, the keys 1 to 4 rate and the keys 1 to 3 answer a
 * quote. Focus moves to **Show answer** for each card, to **Good** once it is
 * turned over, and to **Fine** for a quote.
 */
export function Session({ step, shown, left, busy, onEnd }: SessionProps) {
  const m = messages.session;
  const show = useRef<HTMLButtonElement>(null);
  const good = useRef<HTMLButtonElement>(null);
  const fine = useRef<HTMLButtonElement>(null);
  const moveFocus = useContext(MoveFocus);
  const shownStep = useRef<number | null>(null);
  const revealed = shown.kind === "card" && shown.revealed;

  // Not on the first card of a page that didn't open from another one, such as a story.
  useEffect(() => {
    const opened = shownStep.current !== null || moveFocus;
    shownStep.current = step;
    if (!opened) return;
    (shown.kind === "quote" ? fine : revealed ? good : show).current?.focus();
  }, [step, revealed, shown.kind, moveFocus]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      const key = RATING_KEYS[event.key];
      // A held key repeats: it would otherwise turn the card over and then
      // click Good, which has focus by then, when it is let go.
      if (event.repeat) {
        if (event.key === " " || key) event.preventDefault();
        return;
      }
      if (shown.kind === "quote") {
        const feedback = key && FEEDBACK[key - 1];
        if (feedback && !busy) {
          event.preventDefault();
          shown.onFeedback(feedback);
        }
        return;
      }
      if (event.key === " " && !shown.revealed) {
        // Space on another control, such as End session, does what it does there.
        const target = event.target instanceof Element ? event.target : null;
        if (target?.closest("a, button") && target !== show.current) return;
        event.preventDefault();
        shown.onReveal();
        return;
      }
      if (key && shown.revealed && !busy) {
        event.preventDefault();
        shown.onRate(key);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [shown, busy]);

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
      {shown.kind === "quote" ? (
        <>
          <QuoteCard {...shown.quote} />
          <FeedbackButtons onFeedback={shown.onFeedback} disabled={busy} fineRef={fine} />
        </>
      ) : (
        <>
          <FlipCard {...shown.card} revealed={shown.revealed} />
          {shown.revealed ? (
            <RatingButtons
              intervals={shown.intervals}
              onRate={shown.onRate}
              disabled={busy}
              goodRef={good}
            />
          ) : (
            <Button ref={show} variant="primary" className="w-full" onClick={shown.onReveal}>
              {m.showAnswer}
            </Button>
          )}
        </>
      )}
    </div>
  );
}
