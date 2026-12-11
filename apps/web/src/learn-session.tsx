import {
  cardsLeft,
  createScheduler,
  type Feedback,
  leftToday,
  type NextReview,
  type Rating,
  reachedSize,
} from "@notablia/scheduler";
import { useEffect, useState } from "react";
import {
  giveFeedback,
  type Learning,
  openSession,
  rateShown,
  type Shown,
  showNext,
} from "@/lib/session";
import { deviceTimeZone, readStart } from "@/lib/start";
import { holdFetches, syncAfterAnswer } from "@/lib/sync";
import { Done } from "@/screens/done";
import { Session, type SessionShown } from "@/screens/session";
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
      busy: boolean;
    }
  | { kind: "done"; shown: number; waiting: number | null; next: NextReview | null }
  | { kind: "failed" };

const FAILED: State = { kind: "failed" };

/** The card to show next, or the done screen's data (SCH-9 to SCH-13). */
async function advance(learning: Learning, step: number, account: string): Promise<State> {
  const now = new Date();
  const shown = showNext(learning, now);
  if (!shown) {
    const { session } = learning;
    // At its size with more left today, the session offers Keep going (SCH-13, SCH-18).
    if (reachedSize(session) && leftToday(session) > 0) {
      return { kind: "done", shown: session.shown, waiting: leftToday(session), next: null };
    }
    const { next } = await readStart(now, account, learning.timeZone);
    return { kind: "done", shown: session.shown, waiting: null, next };
  }
  return {
    kind: "showing",
    learning,
    shown,
    step,
    left: cardsLeft(learning.session, now),
    shownAt: now,
    revealed: false,
    busy: false,
  };
}

type LearnSessionProps = {
  /** The account's ID, which seeds the daily draw of quotes (RES-5). */
  account: string;
  onLeave: () => void;
  /** Starts another session of the same size (SCH-18). */
  onKeepGoing: () => void;
};

/**
 * A session from start to done (SCH-9 to SCH-18, RES-6). Each rating and
 * each feedback is stored before the next card shows, so leaving at any time
 * keeps everything given so far (SCH-14).
 */
export function LearnSession({ account, onLeave, onKeepGoing }: LearnSessionProps) {
  const [state, setState] = useState<State>({ kind: "loading" });

  useEffect(() => {
    let current = true;
    void (async () => {
      const scheduler = await createScheduler();
      const learning = await openSession(scheduler, new Date(), deviceTimeZone(), account);
      return advance(learning, 0, account);
    })()
      .catch(() => FAILED)
      .then((first) => {
        if (current) setState(first);
      });
    return () => {
      current = false;
    };
  }, [account]);

  // Events from other devices wait until the session is done (SYNC-7); its
  // end syncs (SYNC-8).
  const running = state.kind === "loading" || state.kind === "showing";
  useEffect(() => {
    if (running) return holdFetches();
  }, [running]);

  if (state.kind === "loading") return null;
  if (state.kind === "failed") return <SessionFailed onBack={onLeave} />;
  if (state.kind === "done") {
    return (
      <Done
        shown={state.shown}
        waiting={state.waiting}
        next={state.next}
        onKeepGoing={onKeepGoing}
        onBack={onLeave}
      />
    );
  }

  const showing = state;
  /** Stores the answer; on success the card must not come back, on failure it stays. */
  async function answer(store: () => Promise<Learning>) {
    if (showing.busy) return;
    setState({ ...showing, busy: true });
    let learning: Learning;
    try {
      learning = await store();
    } catch {
      setState({ ...showing, busy: false });
      return;
    }
    syncAfterAnswer();
    setState(await advance(learning, showing.step + 1, account).catch(() => FAILED));
  }

  const rate = (rating: Rating) =>
    answer(() =>
      rateShown(showing.learning, showing.shown, rating, {
        shownAt: showing.shownAt,
        ratedAt: new Date(),
      }),
    );
  const feedback = (choice: Feedback) =>
    answer(() =>
      giveFeedback(showing.learning, showing.shown, choice, {
        shownAt: showing.shownAt,
        givenAt: new Date(),
      }),
    );

  const { item, intervals } = showing.shown;
  const shown: SessionShown =
    item.kind === "quote"
      ? {
          kind: "quote",
          quote: {
            source: item.source,
            text: item.text,
            work: item.work,
            note: item.note,
            url: item.url,
          },
          onFeedback: (choice) => void feedback(choice),
        }
      : {
          kind: "card",
          card: { source: item.source, term: item.term, body: item.body, url: item.url },
          // A concept always comes with its intervals (`showNext`).
          intervals: intervals ?? ({} as Record<Rating, never>),
          revealed: showing.revealed,
          onReveal: () => setState({ ...showing, revealed: true }),
          onRate: (rating) => void rate(rating),
        };
  return (
    <Session
      step={showing.step}
      shown={shown}
      left={showing.left}
      busy={showing.busy}
      onEnd={onLeave}
    />
  );
}
