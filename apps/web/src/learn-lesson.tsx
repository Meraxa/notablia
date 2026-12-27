import { createScheduler, type Feedback, type Rating } from "@notablia/scheduler";
import { useEffect, useState } from "react";
import { LeaveLessonDialog } from "@/components/leave-lesson-dialog";
import { type DeviceCourse, readCourse } from "@/lib/courses";
import {
  continueRun,
  currentStep,
  feedbackStep,
  finishLesson,
  intervalsOf,
  type LessonMode,
  type LessonRun,
  type LessonRunStep,
  openLesson,
  rateStep,
} from "@/lib/lesson";
import { type LoadedPicture, usePictures } from "@/lib/pictures";
import { usePlaying, useSoundPlayer } from "@/lib/sound";
import { holdFetches, syncAfterAnswer } from "@/lib/sync";
import { Lesson, type LessonShown } from "@/screens/lesson";
import { LessonFinished } from "@/screens/lesson-finished";
import { SessionFailed } from "@/screens/session-failed";
import { cardOf, imageOf, pictureOf, quoteOf } from "./session-cards";

type State =
  | { kind: "loading" }
  | {
      kind: "showing";
      run: LessonRun;
      course: DeviceCourse;
      number: number;
      /** Counts the steps shown, for focus. */
      step: number;
      shownAt: Date;
      revealed: boolean;
      busy: boolean;
      /** The lesson couldn't be stored: its last step is done again (DEV-15). */
      unsaved: boolean;
      /** The lesson's pictures by hash, read before it starts, so no step moves (MEDIA-16). */
      pictures: ReadonlyMap<string | null, LoadedPicture | null>;
    }
  | {
      kind: "finished";
      end: "lesson" | "course" | "read";
      course: string;
      joined: number;
      /** The lesson to open with **Next lesson**, or null. */
      next: string | null;
    }
  | { kind: "failed" };

const FAILED: State = { kind: "failed" };

/** How a lesson in this state is opened (CRS-2, CRS-11, CRS-12); a locked one isn't. */
const MODES: Record<string, LessonMode> = { next: "learn", finished: "read", updated: "update" };

/** The hash of the picture a step shows, or null without one. */
const stepPicture = (step: LessonRunStep) =>
  step.kind === "text" ? (step.image?.sha256 ?? null) : pictureOf(step.item);

/** Says how a recorded lesson ended (CRS-5, CRS-9, CRS-11); `joined` items join the reviews. */
async function ended(run: LessonRun, course: DeviceCourse, joined: number): Promise<State> {
  if (run.lesson.mode !== "read") syncAfterAnswer();
  if (run.lesson.mode !== "learn") {
    return { kind: "finished", end: "read", course: course.title, joined: 0, next: null };
  }
  const after = await readCourse(run.lesson.feedId, new Date());
  const next = after?.next ?? null;
  return {
    kind: "finished",
    end: next ? "lesson" : "course",
    course: course.title,
    joined,
    // A paused source's next lesson can't be started (CRS-19).
    next: next && !after?.paused ? next.itemId : null,
  };
}

type LearnLessonProps = {
  feedId: string;
  itemId: string;
  /** Back to the screen the lesson was opened from. */
  onLeave: () => void;
  /** Opens another lesson of the course in place of this one (CRS-9). */
  onNext: (itemId: string) => void;
};

/**
 * A lesson from start to end (CRS-5 to CRS-11). Its answers stay in memory
 * until its last step, then are recorded together, so leaving keeps nothing.
 */
export function LearnLesson({ feedId, itemId, onLeave, onNext }: LearnLessonProps) {
  const [state, setState] = useState<State>({ kind: "loading" });
  const [leaving, setLeaving] = useState(false);
  const pictures = usePictures();
  const playing = usePlaying();
  const play = useSoundPlayer(state.kind === "showing" ? state.step : null);

  useEffect(() => {
    let current = true;
    void (async (): Promise<State> => {
      const now = new Date();
      const course = await readCourse(feedId, now);
      const index = course?.lessons.findIndex((lesson) => lesson.itemId === itemId) ?? -1;
      const lesson = course?.lessons[index];
      const mode = lesson && MODES[lesson.state];
      // A paused source's next lesson can't be started (CRS-19).
      if (!course || !lesson || !mode || (mode === "learn" && course.paused)) return FAILED;
      const run = await openLesson(await createScheduler(), feedId, itemId, mode);
      if (!run) return FAILED;
      if (!currentStep(run)) return ended(run, course, await finishLesson(run, new Date()));
      const read = await Promise.all(
        run.queue.map(async (step) => {
          const sha256 = stepPicture(step);
          return [sha256, await pictures.load(sha256)] as const;
        }),
      );
      const shownAt = new Date();
      return {
        kind: "showing",
        run,
        course,
        number: index + 1,
        step: 0,
        shownAt,
        revealed: false,
        busy: false,
        unsaved: false,
        pictures: new Map(read),
      };
    })()
      .catch(() => FAILED)
      .then((first) => {
        if (current) setState(first);
      });
    return () => {
      current = false;
    };
  }, [feedId, itemId, pictures]);

  // Events from other devices wait until the lesson ends (SYNC-7).
  const running = state.kind === "loading" || state.kind === "showing";
  useEffect(() => {
    if (running) return holdFetches();
  }, [running]);

  if (state.kind === "loading") return null;
  if (state.kind === "failed") return <SessionFailed lesson onBack={onLeave} />;
  if (state.kind === "finished") {
    const { next } = state;
    return (
      <LessonFinished
        end={state.end}
        course={state.course}
        joined={state.joined}
        onNext={next ? () => onNext(next) : null}
        onDone={onLeave}
      />
    );
  }

  const showing = state;
  const { run } = showing;
  /** Moves to the run's next step, or finishes the lesson after its last. */
  function moveTo(after: LessonRun) {
    if (showing.busy) return;
    if (currentStep(after)) {
      setState({
        ...showing,
        run: after,
        step: showing.step + 1,
        shownAt: new Date(),
        revealed: false,
        unsaved: false,
      });
      return;
    }
    // The last step stays on screen while the lesson is recorded.
    setState({ ...showing, unsaved: false, busy: true });
    void finishLesson(after, new Date()).then(
      (joined) =>
        ended(after, showing.course, joined)
          .catch(() => FAILED)
          .then(setState),
      () => setState({ ...showing, unsaved: true, busy: false }),
    );
  }

  const step = currentStep(run) as LessonRunStep;
  const onContinue = () => moveTo(continueRun(run));
  const reading = run.lesson.mode !== "learn";
  const picture = showing.pictures.get(stepPicture(step)) ?? null;
  let shown: LessonShown;
  if (step.kind === "text") {
    shown = { kind: "text", body: step.body, image: imageOf(step.image, picture), onContinue };
  } else if (reading) {
    const { item } = step;
    shown = {
      kind: "read",
      content:
        item.kind === "quote"
          ? { kind: "quote", quote: quoteOf(item, play, playing) }
          : { kind: "card", card: cardOf(item, play, picture) },
      onContinue,
    };
  } else if (step.item.kind === "quote") {
    shown = {
      kind: "quote",
      quote: quoteOf(step.item, play, playing),
      onFeedback: (choice: Feedback) =>
        moveTo(feedbackStep(run, choice, { shownAt: showing.shownAt, givenAt: new Date() })),
    };
  } else {
    shown = {
      kind: "card",
      card: cardOf(step.item, play, picture),
      intervals: intervalsOf(run, step.item, showing.shownAt),
      revealed: showing.revealed,
      onReveal: () => setState({ ...showing, revealed: true }),
      onRate: (rating: Rating) =>
        moveTo(rateStep(run, rating, { shownAt: showing.shownAt, ratedAt: new Date() })),
    };
  }

  return (
    <>
      <Lesson
        title={run.lesson.title}
        step={showing.step}
        number={showing.number}
        lessons={showing.course.lessons.length}
        done={run.index}
        steps={run.queue.length}
        repeat={step.kind === "practice" && step.repeat}
        reading={reading}
        shown={shown}
        busy={showing.busy}
        covered={leaving}
        unsaved={showing.unsaved}
        onLeave={() => (reading ? onLeave() : setLeaving(true))}
      />
      <LeaveLessonDialog open={leaving} onOpenChange={setLeaving} onLeave={onLeave} />
    </>
  );
}
