import {
  cardsLeft,
  createScheduler,
  type ExtraRequest,
  type Feedback,
  type Interval,
  interval,
  leftToday,
  type NextReview,
  RATINGS,
  type Rating,
  reachedSize,
} from "@notablia/scheduler";
import { useLiveQuery } from "dexie-react-hooks";
import { useEffect, useRef, useState } from "react";
import type { SpeakStatus } from "@/components/speak-card";
import type { WordOutcome } from "@/components/word-card";
import { isAnswer } from "@/kinds/quote/questions";
import type { OtherWord } from "@/kinds/vocab/answers";
import { deviceDb } from "@/lib/db";
import { type LoadedPicture, type Pictures, usePictures } from "@/lib/pictures";
import {
  checkAnswer,
  giveFeedback,
  inUsableWay,
  isRight,
  type Learning,
  type LearningSource,
  markShown,
  openSession,
  pauseWay,
  rateShown,
  ratingFor,
  readSourceLearning,
  type SessionItem,
  type Shown,
  type SourceLearning,
  type SourceSessionRequest,
  showNext,
  undoMark,
} from "@/lib/session";
import { playSound, usePlaying, usePlayOnce, useSoundPlayer } from "@/lib/sound";
import { type Heard, type Listening, listenFor } from "@/lib/speech";
import { deviceTimeZone, readStart } from "@/lib/start";
import { holdFetches, syncAfterAnswer } from "@/lib/sync";
import { Done } from "@/screens/done";
import { Session, type SessionShown } from "@/screens/session";
import { SessionFailed } from "@/screens/session-failed";
import { cardOf, pictureOf, quoteOf } from "./session-cards";

/** What has happened on a card so far. */
interface Progress {
  revealed: boolean;
  /** Another right word typed for the one asked for (VOC-12). */
  other: OtherWord | null;
  /** A typed or spoken answer, rated and stored, until **Continue** (VOC-11). */
  outcome: (WordOutcome & { comesBack: Interval; mistakes: ReadonlySet<number> }) | null;
  /** Failed tries to store the answer: a list to order or match starts over with each (DEV-15). */
  attempt: number;
  /** Speaking: what is going on, or what came of the last try. */
  spoken: SpeakStatus | null;
  /** Speaking: something else was heard once already (VOC-24). */
  misheard: boolean;
  /** Speaking: what was heard the second time; the user rates (VOC-24). */
  heard: string | null;
  /** A typed command or term that differs from the right one; the user rates (EX-8). */
  typed: string | null;
  /** The word was to be said, but speech couldn't be recognized (VOC-22). */
  speechFailed: boolean;
  /** How the question went that a quote started with (QUO-7); nothing is stored for it (QUO-8). */
  answered: { right: boolean; given: string | null } | null;
  /** The last answer couldn't be stored, and is asked for again (DEV-15). */
  unsaved: boolean;
  markUnsaved: boolean;
  busy: boolean;
}

/**
 * How long a card ignores taps and keys once the browser stopped listening:
 * what was meant for **Stop** must not rate the word (VOC-21).
 */
const SETTLE_MS = 500;

const UNTOUCHED: Progress = {
  revealed: false,
  other: null,
  outcome: null,
  attempt: 0,
  spoken: null,
  misheard: false,
  heard: null,
  typed: null,
  speechFailed: false,
  answered: null,
  unsaved: false,
  markUnsaved: false,
  busy: false,
};

type Showing = Progress & {
  kind: "showing";
  learning: Learning;
  shown: Shown;
  step: number;
  done: number;
  left: number;
  shownAt: Date;
  /** The item's picture, read before the card shows, so nothing on it moves (MEDIA-16). */
  picture: LoadedPicture | null;
  /**
   * The card marked last, as it was, until another card is answered (SCH-28).
   * It has the one marked before it in the same way.
   */
  undo?: Showing | undefined;
};

type State =
  | { kind: "loading" }
  | Showing
  | {
      kind: "done";
      shown: number;
      waiting: number | null;
      next: NextReview | null;
      nothingNow?: boolean;
    }
  | {
      kind: "source-done";
      shown: number;
      source: LearningSource;
      extra: ExtraRequest | undefined;
      availability: SourceLearning;
      other: number;
    }
  | { kind: "failed" };

const NONE: ReadonlySet<number> = new Set();

const FAILED: State = { kind: "failed" };

/** The card to show next, or the done screen's data (SCH-9 to SCH-13). */
async function advance(
  learning: Learning,
  step: number,
  account: string,
  pictures: Pictures,
): Promise<State> {
  const now = new Date();
  const shown = showNext(learning, now);
  if (!shown) {
    const { session, source, timeZone } = learning;
    if (source) {
      const extra = source.batch ? { kind: "continue" as const, batch: source.batch } : undefined;
      const [availability, mixed] = await Promise.all([
        readSourceLearning(source.details.feedId, now, account, timeZone, extra),
        readStart(now, account, timeZone),
      ]);
      const ownMixed =
        mixed.sources.find(({ feedId }) => feedId === source.details.feedId)?.today ?? 0;
      return {
        kind: "source-done",
        shown: session.shown,
        source: source.details,
        extra,
        availability,
        other: mixed.due + mixed.newToday + (mixed.quotes ?? 0) - ownMixed,
      };
    }
    // At its size with more left today, the session offers Keep going (SCH-13, SCH-18).
    if (reachedSize(session) && leftToday(session) > 0) {
      return { kind: "done", shown: session.shown, waiting: leftToday(session), next: null };
    }
    const { next, answeredToday } = await readStart(now, account, learning.timeZone);
    return { kind: "done", shown: session.shown, waiting: null, next, nothingNow: !answeredToday };
  }
  return {
    kind: "showing",
    learning,
    shown: await inUsableWay(learning, shown, now),
    step,
    done: learning.session.shown,
    left: cardsLeft(learning.session, now),
    // The time to answer starts once the card can show.
    picture: await pictures.load(pictureOf(shown.item)),
    shownAt: new Date(),
    ...UNTOUCHED,
  };
}

/** The sound of a listening card (VOC-18), or null for every other card. */
function heardOn(shown: Shown): string | null {
  return "way" in shown && shown.way === "listen" ? shown.item.word.sound : null;
}

function markedName(shown: Shown): string {
  const item = shown.item;
  if (item.kind === "vocab") return item.word.word;
  return item.kind === "note" ? item.headline : "";
}

type LearnSessionProps = {
  /** The account's ID, which seeds the daily draw of quotes (RES-5). */
  account: string;
  request?: SourceSessionRequest;
  onLeave: () => void;
  /** Starts another session of the same scope (SCH-18), possibly with an extra batch. */
  onKeepGoing: (request?: SourceSessionRequest) => void;
};

/**
 * A session from start to done (SCH-9 to SCH-18, RES-6). Each rating and
 * each feedback is stored before the next card shows, so leaving at any time
 * keeps everything given so far (SCH-14).
 */
export function LearnSession({ account, request, onLeave, onKeepGoing }: LearnSessionProps) {
  const [state, setState] = useState<State>({ kind: "loading" });
  const pictures = usePictures();
  const playing = usePlaying();
  const play = useSoundPlayer(state.kind === "showing" ? state.step : null);
  usePlayOnce(
    state.kind === "showing" ? heardOn(state.shown) : null,
    state.kind === "showing" ? state.step : null,
  );

  // Leaving the session ends what the browser listens for.
  const hearing = useRef<Listening | null>(null);
  // Something is stored, or the next card is on its way: one at a time.
  const writing = useRef(false);
  const heardAt = useRef(Number.NEGATIVE_INFINITY);
  const spokenBefore = useLiveQuery(
    async () => (await deviceDb().seenHints.get("speech")) !== undefined,
    [],
  );
  useEffect(() => () => hearing.current?.cancel(), []);

  useEffect(() => {
    let current = true;
    void (async () => {
      const scheduler = await createScheduler();
      const learning = await openSession(
        scheduler,
        new Date(),
        deviceTimeZone(),
        account,
        undefined,
        request,
      );
      return advance(learning, 0, account, pictures);
    })()
      .catch(() => FAILED)
      .then((first) => {
        if (current) setState(first);
      });
    return () => {
      current = false;
    };
  }, [account, pictures, request]);

  // Events from other devices wait until the session is done (SYNC-7); its
  // end syncs (SYNC-8).
  const running = state.kind === "loading" || state.kind === "showing";
  useEffect(() => {
    if (running) return holdFetches();
  }, [running]);

  if (state.kind === "loading") return null;
  if (state.kind === "failed") return <SessionFailed onBack={onLeave} />;
  if (state.kind === "source-done") {
    const { source, availability, extra, other, shown } = state;
    return (
      <Done
        shown={shown}
        waiting={availability.kind === "ready" ? availability.count : null}
        next={availability.kind === "none" ? availability.next : null}
        scope={{
          source,
          other,
          offered: availability.kind === "extra" ? availability.count : null,
          onExtra: (count) => onKeepGoing({ source, extra: { kind: "offer", count } }),
        }}
        onKeepGoing={() => onKeepGoing({ source, extra })}
        onBack={onLeave}
      />
    );
  }
  if (state.kind === "done") {
    return (
      <Done
        shown={state.shown}
        waiting={state.waiting}
        next={state.next}
        nothingNow={state.nothingNow ?? false}
        onKeepGoing={() => onKeepGoing()}
        onBack={onLeave}
      />
    );
  }

  const showing = state;
  const settling = () => performance.now() - heardAt.current < SETTLE_MS;
  const goOn = (learning: Learning) =>
    advance(learning, showing.step + 1, account, pictures).catch(() => FAILED);
  /**
   * Stores the answer, then shows what `after` makes of it, the next card by
   * default. On success the card must not come back; on failure it stays and
   * says so (DEV-15). Meanwhile it looks like `during`.
   */
  async function answer(
    store: () => Promise<Learning>,
    after: (learning: Learning) => State | Promise<State> = goOn,
    during: Showing = showing,
  ) {
    if (showing.busy || writing.current || settling()) return;
    writing.current = true;
    setState({ ...during, unsaved: false, markUnsaved: false, busy: true });
    try {
      const learning = await store();
      syncAfterAnswer();
      setState(await after(learning));
    } catch {
      setState({
        ...showing,
        unsaved: true,
        markUnsaved: false,
        busy: false,
        attempt: showing.attempt + 1,
      });
    } finally {
      writing.current = false;
    }
  }

  async function changeMark(previous?: Showing) {
    if (showing.busy || writing.current) return;
    writing.current = true;
    hearing.current?.cancel();
    const before: Showing = {
      ...showing,
      spoken: showing.spoken?.kind === "listening" ? null : showing.spoken,
      unsaved: false,
      markUnsaved: false,
    };
    setState({ ...before, busy: true });
    try {
      const now = new Date();
      if (previous) {
        const learning = await undoMark(previous.learning, showing.learning, previous.shown, now);
        setState({
          ...previous,
          learning,
          typed: null,
          outcome: previous.outcome && { ...previous.outcome, typed: null },
          shownAt: now,
          step: showing.step + 1,
        });
      } else {
        const learning = await markShown(showing.learning, showing.shown, now);
        const next = await goOn(learning);
        setState(next.kind === "showing" ? { ...next, undo: before } : next);
      }
      syncAfterAnswer();
    } catch {
      setState({ ...before, markUnsaved: true });
    } finally {
      writing.current = false;
    }
  }

  function continueAfterAnswer() {
    if (showing.busy || writing.current || settling()) return;
    // A mark while the next card's picture loads would lose to that card.
    writing.current = true;
    void goOn(showing.learning).then((next) => {
      writing.current = false;
      setState(next);
    });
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

  /**
   * Rates an answer notablia can check itself, and turns the card over instead
   * of moving on (VOC-11, VOC-23, EX-8, EX-12).
   */
  function rateAnswer(
    outcome: WordOutcome,
    during?: Showing,
    rating: Rating = outcome.right ? RATINGS.good : RATINGS.again,
    mistakes: ReadonlySet<number> = NONE,
  ) {
    const ratedAt = new Date();
    const { shown, shownAt } = showing;
    return answer(
      () => rateShown(showing.learning, shown, rating, { shownAt, ratedAt }),
      (learning) => {
        const dueAt = learning.cards.get(shown.pick.skillId)?.dueAt ?? ratedAt;
        const comesBack = interval(dueAt.getTime() - ratedAt.getTime());
        return {
          ...showing,
          unsaved: false,
          markUnsaved: false,
          undo: undefined,
          learning,
          outcome: { ...outcome, comesBack, mistakes },
        };
      },
      during,
    );
  }

  /**
   * The same card another way, as a new step, so that its main action gets the
   * focus, and none of this sort for an hour (VOC-19, VOC-22).
   */
  async function changeWay(speechFailed = false) {
    if (showing.busy || writing.current || settling()) return;
    setState({ ...showing, busy: true });
    try {
      const shown = await pauseWay(showing.learning, showing.shown, new Date());
      setState({ ...showing, ...UNTOUCHED, shown, speechFailed, step: showing.step + 1 });
    } catch {
      setState({ ...showing, busy: false });
    }
  }

  /** Listens to the user once, and compares what was heard (VOC-21 to VOC-25). */
  function speak(item: SessionItem & { kind: "vocab" }) {
    if (showing.busy || writing.current || settling()) return;
    const asked: Showing = { ...showing, unsaved: false, markUnsaved: false };
    const listening: Showing = { ...asked, spoken: { kind: "listening" } };
    const compare = (heard: Heard) => {
      if (heard.kind === "unavailable") return void changeWay(true);
      if (heard.kind === "nothing") return setState({ ...asked, spoken: { kind: "nothing" } });
      // Only a hint: without it the card works all the same.
      void deviceDb()
        .seenHints.put({ hint: "speech" })
        .catch(() => {});
      const check = checkAnswer(showing.learning, item, heard.alternatives);
      if (check.verdict === "right") {
        return void rateAnswer({ right: true, typed: null }, listening);
      }
      if (check.verdict === "other") {
        return setState({ ...asked, spoken: { kind: "other", other: check.other } });
      }
      const [first] = heard.alternatives;
      setState(
        showing.misheard
          ? { ...asked, heard: first }
          : { ...asked, misheard: true, spoken: { kind: "misheard", heard: first } },
      );
    };
    setState(listening);
    hearing.current = listenFor(item.word.language, (heard) => {
      compare(heard);
      heardAt.current = performance.now();
    });
  }

  const current = showing.shown;
  let shown: SessionShown;
  if ("question" in current) {
    const { item, question } = current;
    shown =
      question && !showing.answered
        ? {
            kind: "question",
            text: item.text,
            work: item.work,
            question,
            onAnswer: (given) => {
              const right = given !== null && isAnswer(question, item.work, given);
              setState({ ...showing, answered: { right, given } });
            },
          }
        : {
            kind: "quote",
            quote: {
              ...quoteOf(item, play, playing),
              outcome:
                question && showing.answered ? { ...showing.answered, ask: question.ask } : null,
              marked: question?.ask === "phrase" ? question.phrase : null,
            },
            onFeedback: (choice) => void feedback(choice),
          };
  } else if ("exercise" in current && current.asked) {
    const { asked, item } = current;
    const common = {
      attempt: showing.attempt,
      source: item.source,
      headline: item.headline,
      url: item.url,
      asked: asked.part,
      outcome: showing.outcome,
      onAnswered: (mistakes: ReadonlySet<number>) =>
        void rateAnswer(
          { right: mistakes.size === 0, typed: null },
          showing,
          ratingFor(mistakes.size),
          mistakes,
        ),
      onContinue: continueAfterAnswer,
    };
    if (asked.exercise === "order") shown = { kind: "order", content: asked.content, ...common };
    else if (asked.exercise === "match") {
      shown = { kind: "match", content: asked.content, ...common };
    } else shown = { kind: "fill", content: asked.content, ...common };
  } else if ("exercise" in current && current.exercise === "type") {
    const { item, intervals } = current;
    const { source, headline, content, url } = item;
    shown = {
      kind: "answer",
      source,
      headline,
      content,
      url,
      intervals,
      picture: showing.picture,
      typed: showing.typed,
      outcome: showing.outcome,
      onCheck: (typed) => {
        if (isRight(item, typed)) void rateAnswer({ right: true, typed });
        else setState({ ...showing, unsaved: false, typed });
      },
      onGiveUp: () => void rateAnswer({ right: false, typed: null }),
      onRate: (rating) => void rate(rating),
      onContinue: continueAfterAnswer,
    };
  } else if ("way" in current && current.way === "type") {
    const { item } = current;
    shown = {
      kind: "type",
      source: item.source,
      word: item.word,
      url: item.url,
      other: showing.other,
      speechFailed: showing.speechFailed,
      outcome: showing.outcome,
      onCheck: (typed) => {
        const check = checkAnswer(showing.learning, item, [typed]);
        // Another word that fits is neither right nor wrong: nothing is rated (VOC-12).
        if (check.verdict === "other") {
          setState({ ...showing, unsaved: false, other: check.other });
          return false;
        }
        void rateAnswer({ right: check.verdict === "right", typed });
        return true;
      },
      onGiveUp: () => void rateAnswer({ right: false, typed: null }),
      onContinue: continueAfterAnswer,
      onPlay: play(item.word),
      picture: showing.picture,
    };
  } else if ("way" in current && current.way === "speak") {
    const { item } = current;
    shown = {
      kind: "speak",
      source: item.source,
      word: item.word,
      url: item.url,
      status: showing.spoken,
      firstTime: spokenBefore === false,
      heard: showing.heard,
      outcome: showing.outcome,
      intervals: current.intervals,
      onSpeak: () => speak(item),
      onStop: () => hearing.current?.stop(),
      onGiveUp: () => void rateAnswer({ right: false, typed: null }),
      onCantSpeak: () => void changeWay(),
      onRate: (rating) => void rate(rating),
      onContinue: continueAfterAnswer,
      onPlay: play(item.word),
      picture: showing.picture,
    };
  } else {
    const heard = heardOn(current);
    const card = cardOf(current.item, play, showing.picture);
    shown = {
      kind: "card",
      card:
        card.kind === "word"
          ? {
              ...card,
              speechFailed: showing.speechFailed,
              ...(heard && { listening: true, onPlay: () => void playSound(heard) }),
            }
          : card,
      onCantListen: heard ? () => void changeWay() : null,
      // A card to recall always comes with its intervals (`showNext`).
      intervals: current.intervals ?? ({} as Record<Rating, never>),
      revealed: showing.revealed,
      // Not while the card is about to come another way (VOC-19).
      onReveal: () => {
        if (!showing.busy && !settling()) setState({ ...showing, revealed: true });
      },
      onRate: (rating) => void rate(rating),
    };
  }
  return (
    <Session
      step={showing.step}
      shown={shown}
      done={showing.done}
      left={showing.left}
      busy={showing.busy}
      unsaved={showing.unsaved}
      markUnsaved={showing.markUnsaved}
      onMark={current.item.kind !== "quote" ? () => void changeMark() : undefined}
      undoMark={
        showing.undo && {
          name: markedName(showing.undo.shown),
          onUndo: () => void changeMark(showing.undo),
        }
      }
      sourceTitle={showing.learning.source?.details.title}
      onEnd={onLeave}
    />
  );
}
