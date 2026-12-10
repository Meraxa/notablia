import { cardsLeft, createScheduler, type NextReview, type Rating } from "@notablia/scheduler";
import { useEffect, useState } from "react";
import { type Learning, openSession, rateShown, type Shown, showNext } from "@/lib/session";
import { deviceTimeZone, readStart } from "@/lib/start";
import { Done } from "@/screens/done";
import { Session } from "@/screens/session";
import { SessionFailed } from "@/screens/session-failed";

type State =
  | { kind: "loading" }
  | {
      kind: "showing";
      learning: Learning;
      shown: Shown;
      step: number;
      left: number;
      shownAt: Date;
      revealed: boolean;
      rating: boolean;
    }
  | { kind: "done"; rated: number; next: NextReview | null }
  | { kind: "failed" };

const FAILED: State = { kind: "failed" };

/** The card to show next, or the done screen's data (SCH-10 to SCH-13). */
async function advance(learning: Learning, step: number): Promise<State> {
  const now = new Date();
  const shown = showNext(learning, now);
  if (!shown) {
    const { next } = await readStart(now, learning.timeZone);
    return { kind: "done", rated: learning.session.shown, next };
  }
  return {
    kind: "showing",
    learning,
    shown,
    step,
    left: cardsLeft(learning.session, now),
    shownAt: now,
    revealed: false,
    rating: false,
  };
}

/**
 * A session from start to done (SCH-9 to SCH-15). Each rating is stored
 * before the next card shows, so leaving at any time keeps every rating
 * made so far (SCH-14).
 */
export function LearnSession({ onLeave }: { onLeave: () => void }) {
  const [state, setState] = useState<State>({ kind: "loading" });

  useEffect(() => {
    let current = true;
    void (async () => {
      const learning = await openSession(await createScheduler(), new Date(), deviceTimeZone());
      return advance(learning, 0);
    })()
      .catch(() => FAILED)
      .then((first) => {
        if (current) setState(first);
      });
    return () => {
      current = false;
    };
  }, []);

  if (state.kind === "loading") return null;
  if (state.kind === "failed") return <SessionFailed onBack={onLeave} />;
  if (state.kind === "done") return <Done rated={state.rated} next={state.next} onBack={onLeave} />;

  const showing = state;
  async function rate(rating: Rating) {
    if (showing.rating) return;
    setState({ ...showing, rating: true });
    let learning: Learning;
    try {
      learning = await rateShown(showing.learning, showing.shown, rating, {
        shownAt: showing.shownAt,
        ratedAt: new Date(),
      });
    } catch {
      // Not stored: the card stays, to be rated again.
      setState({ ...showing, rating: false });
      return;
    }
    // Stored: the card must not come back for a second rating.
    setState(await advance(learning, showing.step + 1).catch(() => FAILED));
  }

  const { item } = showing.shown;
  return (
    <Session
      step={showing.step}
      card={{ source: item.source, term: item.term, body: item.body, url: item.url }}
      intervals={showing.shown.intervals}
      left={showing.left}
      revealed={showing.revealed}
      rating={showing.rating}
      onReveal={() => setState({ ...showing, revealed: true })}
      onRate={(rating) => void rate(rating)}
      onEnd={onLeave}
    />
  );
}
