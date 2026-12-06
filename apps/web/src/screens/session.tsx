import type { Interval, Rating } from "@notablia/scheduler";
import { X } from "lucide-react";
import { useContext, useEffect, useRef } from "react";
import { FlipCard } from "@/components/flip-card";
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

type SessionProps = {
  /** Counts the cards shown so far; a new step is a new card, even the same one again. */
  step: number;
  card: SessionCard;
  intervals: Record<Rating, Interval>;
  /** Cards left, with the learning cards due soon (SCH-12). */
  left: number;
  revealed: boolean;
  /** A rating is being stored. */
  rating: boolean;
  onReveal: () => void;
  onRate: (rating: Rating) => void;
  onEnd: () => void;
};

const RATING_KEYS: Record<string, Rating> = { "1": 1, "2": 2, "3": 3, "4": 4 };

/**
 * A session, full-screen: **End session** and how many cards are left, the
 * flip card, and **Show answer** or the ratings (SCH-1, SCH-12, SCH-14). The
 * space bar shows the answer and the keys 1 to 4 rate. Focus moves to
 * **Show answer** for each card and to **Good** once it is turned over.
 */
export function Session({
  step,
  card,
  intervals,
  left,
  revealed,
  rating,
  onReveal,
  onRate,
  onEnd,
}: SessionProps) {
  const m = messages.session;
  const show = useRef<HTMLButtonElement>(null);
  const good = useRef<HTMLButtonElement>(null);
  const moveFocus = useContext(MoveFocus);
  const shownStep = useRef<number | null>(null);

  // Not on the first card of a page that didn't open from another one, such as a story.
  useEffect(() => {
    const opened = shownStep.current !== null || moveFocus;
    shownStep.current = step;
    if (opened) (revealed ? good : show).current?.focus();
  }, [step, revealed, moveFocus]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      // A held key repeats: it would otherwise turn the card over and then
      // click Good, which has focus by then, when it is let go.
      if (event.repeat) {
        if (event.key === " " || RATING_KEYS[event.key]) event.preventDefault();
        return;
      }
      if (event.key === " " && !revealed) {
        // Space on another control, such as End session, does what it does there.
        const target = event.target instanceof Element ? event.target : null;
        if (target?.closest("a, button") && target !== show.current) return;
        event.preventDefault();
        onReveal();
        return;
      }
      const key = RATING_KEYS[event.key];
      if (key && revealed && !rating) {
        event.preventDefault();
        onRate(key);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [revealed, rating, onReveal, onRate]);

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
      <FlipCard {...card} revealed={revealed} />
      {revealed ? (
        <RatingButtons intervals={intervals} onRate={onRate} disabled={rating} goodRef={good} />
      ) : (
        <Button ref={show} variant="primary" className="w-full" onClick={onReveal}>
          {m.showAnswer}
        </Button>
      )}
    </div>
  );
}
