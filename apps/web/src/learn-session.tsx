import {
  cardsLeft,
  createScheduler,
  type Feedback,
  type Interval,
  interval,
  leftToday,
  type NextReview,
  RATINGS,
  type Rating,
  reachedSize,
} from "@notablia/scheduler";
import { useEffect, useState } from "react";
import type { WordOutcome } from "@/components/word-card";
import type { OtherWord } from "@/kinds/vocab/typed";
import {
  cantListen,
  checkAnswer,
  giveFeedback,
  inUsableWay,
  type Learning,
  openSession,
  rateShown,
  type Shown,
  showNext,
} from "@/lib/session";
import { playSound, usePlayOnce, useWordPlayer } from "@/lib/sound";
import { deviceTimeZone, readStart } from "@/lib/start";
import { holdFetches, syncAfterAnswer } from "@/lib/sync";
import { Done } from "@/screens/done";
import { Session, type SessionShown } from "@/screens/session";
import { SessionFailed } from "@/screens/session-failed";
import { cardOf, quoteOf } from "./session-cards";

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
      /** Another right word typed for the one asked for (VOC-12). */
      other: OtherWord | null;
      /** A typed answer, rated and stored, until **Continue** (VOC-11). */
      outcome: (WordOutcome & { comesBack: Interval }) | null;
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
    shown: await inUsableWay(learning, shown, now),
    step,
    left: cardsLeft(learning.session, now),
    shownAt: now,
    revealed: false,
    other: null,
    outcome: null,
    busy: false,
  };
}

/** The sound of a listening card (VOC-18), or null for every other card. */
function heardOn(shown: Shown): string | null {
  return "way" in shown && shown.way === "listen" ? shown.item.word.sound : null;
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
  const play = useWordPlayer(state.kind === "showing" ? state.step : null);
  usePlayOnce(
    state.kind === "showing" ? heardOn(state.shown) : null,
    state.kind === "showing" ? state.step : null,
  );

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
  const goOn = (learning: Learning) =>
    advance(learning, showing.step + 1, account).catch(() => FAILED);
  /**
   * Stores the answer, then shows what `after` makes of it, the next card by
   * default. On success the card must not come back, on failure it stays.
   */
  async function answer(
    store: () => Promise<Learning>,
    after: (learning: Learning) => State | Promise<State> = goOn,
  ) {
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
    setState(await after(learning));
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

  /** Rates a typed answer, and turns the card over instead of moving on (VOC-11). */
  function rateTyped(outcome: WordOutcome) {
    const ratedAt = new Date();
    const rating = outcome.right ? RATINGS.good : RATINGS.again;
    const { shown, shownAt } = showing;
    return answer(
      () => rateShown(showing.learning, shown, rating, { shownAt, ratedAt }),
      (learning) => {
        const dueAt = learning.cards.get(shown.pick.skillId)?.dueAt ?? ratedAt;
        const comesBack = interval(dueAt.getTime() - ratedAt.getTime());
        return { ...showing, learning, outcome: { ...outcome, comesBack } };
      },
    );
  }

  /** The same card another way, as a new step, so that its main action gets the focus (VOC-19). */
  async function listenLater() {
    if (showing.busy) return;
    setState({ ...showing, busy: true });
    try {
      const shown = await cantListen(showing.learning, showing.shown, new Date());
      setState({ ...showing, shown, step: showing.step + 1 });
    } catch {
      setState({ ...showing, busy: false });
    }
  }

  const current = showing.shown;
  let shown: SessionShown;
  if (current.item.kind === "quote") {
    shown = {
      kind: "quote",
      quote: quoteOf(current.item),
      onFeedback: (choice) => void feedback(choice),
    };
  } else if ("way" in current && current.way === "type") {
    const { item } = current;
    shown = {
      kind: "type",
      source: item.source,
      word: item.word,
      url: item.url,
      other: showing.other,
      outcome: showing.outcome,
      onCheck: (typed) => {
        const check = checkAnswer(showing.learning, item, typed);
        // Another word that fits is neither right nor wrong: nothing is rated (VOC-12).
        if (check.verdict === "other") {
          setState({ ...showing, other: check.other });
          return false;
        }
        void rateTyped({ right: check.verdict === "right", typed });
        return true;
      },
      onGiveUp: () => void rateTyped({ right: false, typed: null }),
      onContinue: () => void goOn(showing.learning).then(setState),
      onPlay: play(item.word),
    };
  } else {
    const heard = heardOn(current);
    const card = cardOf(current.item, play);
    shown = {
      kind: "card",
      card:
        heard && card.kind === "word"
          ? { ...card, listening: true, onPlay: () => void playSound(heard) }
          : card,
      onCantListen: heard ? () => void listenLater() : null,
      // A card to recall always comes with its intervals (`showNext`).
      intervals: current.intervals ?? ({} as Record<Rating, never>),
      revealed: showing.revealed,
      // Not while the card is about to come another way (VOC-19).
      onReveal: () => {
        if (!showing.busy) setState({ ...showing, revealed: true });
      },
      onRate: (rating) => void rate(rating),
    };
  }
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
