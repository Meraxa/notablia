import {
  type Card,
  type Feedback,
  type Interval,
  interval,
  type Rating,
  type ResurfaceEvent,
  type ReviewEvent,
  rateAndRecord,
  recordFeedback,
  recordStudy,
  type Scheduler,
} from "@notablia/scheduler";
import { firstSkillOf, type ItemImage, lessonContent, schedules } from "@/kinds";
import { type DeviceDb, deviceDb, studySkill, utcOffset } from "./db";
import { type SessionItem, sessionItem } from "./session";
import { rebuildCard } from "./sync";

// A lesson on the device: its steps one at a time, answers kept in memory
// until it is finished, then recorded together (CRS-5 to CRS-11).
// docs/architecture/courses.md, "The lesson screen".

/** A step as the lesson screen shows it (CRS-7). */
export type LessonRunStep =
  | { kind: "text"; body: string; image: ItemImage | null }
  /** `repeat`: an exercise rated Again, shown once more at the end (CRS-8). */
  | { kind: "practice"; item: SessionItem; repeat: boolean };

/** How the lesson is opened (CRS-2, CRS-11, CRS-12). */
export type LessonMode =
  /** The next lesson: its answers are recorded when it is finished. */
  | "learn"
  /** A finished lesson read again: nothing is recorded. */
  | "read"
  /** An updated lesson read again: reading it to its end records a study event. */
  | "update";

/** A lesson opened on the device. */
export interface OpenedLesson {
  feedId: string;
  itemId: string;
  skillId: string;
  revision: string;
  title: string;
  /** The source's title, shown on its exercises. */
  source: string;
  mode: LessonMode;
  steps: LessonRunStep[];
}

/** A lesson being worked through: where it is and what was answered so far. */
export interface LessonRun {
  lesson: OpenedLesson;
  scheduler: Scheduler;
  queue: LessonRunStep[];
  /** The step on screen; `queue.length` once the last step is done. */
  index: number;
  reviews: ReviewEvent[];
  feedback: ResurfaceEvent[];
  /** The practised items' cards, as the answers so far leave them. */
  cards: ReadonlyMap<string, Card>;
}

/**
 * Opens a lesson: its text steps and its practice steps, each with the item
 * it practises as a session shows it. A step naming an item this app doesn't
 * show, or a step of a type it doesn't know, is left out (FEED-16, FEED-17).
 * Null when the lesson isn't on the device.
 */
export async function openLesson(
  scheduler: Scheduler,
  feedId: string,
  itemId: string,
  mode: LessonMode,
  db: DeviceDb = deviceDb(),
): Promise<LessonRun | null> {
  const [source, rows, cards] = await Promise.all([
    db.sources.get(feedId),
    db.items.where("feedId").equals(feedId).toArray(),
    db.cards.toArray(),
  ]);
  const row = rows.find((candidate) => candidate.itemId === itemId);
  const content = row && lessonContent(row);
  if (!source || !row || !content) return null;
  const byId = new Map(rows.map((candidate) => [candidate.itemId, candidate]));
  const steps = content.steps.flatMap((step): LessonRunStep[] => {
    if (step.type === "text") return [{ kind: "text", body: step.body, image: step.image }];
    const target = byId.get(step.item);
    const skill = target && schedules(target) ? firstSkillOf(target) : undefined;
    const item = target && skill ? sessionItem(target, skill, source.title) : null;
    return item ? [{ kind: "practice", item, repeat: false }] : [];
  });
  const lesson: OpenedLesson = {
    feedId,
    itemId,
    skillId: studySkill(feedId, itemId),
    revision: row.revision,
    title: content.title,
    source: source.title,
    mode,
    steps,
  };
  return {
    lesson,
    scheduler,
    queue: steps,
    index: 0,
    reviews: [],
    feedback: [],
    cards: new Map(cards.map((card) => [card.cardId, card])),
  };
}

/** The step on screen, or null once the last one is done. */
export function currentStep(run: LessonRun): LessonRunStep | null {
  return run.queue[run.index] ?? null;
}

/** When a card would come back with each rating, from its state so far (SCH-2). */
export function intervalsOf(
  run: LessonRun,
  item: SessionItem,
  now: Date,
): Record<Rating, Interval> {
  const card = run.cards.get(item.skillId) ?? run.scheduler.newCard(item.skillId, now);
  const intervals = {} as Record<Rating, Interval>;
  for (const { rating, intervalMs } of run.scheduler.preview(card, now)) {
    intervals[rating] = interval(intervalMs);
  }
  return intervals;
}

/** Moves on after a text step, or after an exercise read again (CRS-11). */
export function continueRun(run: LessonRun): LessonRun {
  return { ...run, index: run.index + 1 };
}

/**
 * Rates the concept or word on screen, in memory: its card moves on, so a second
 * answer builds on the first. Rated Again for the first time, it comes back
 * once more after the last step (CRS-8).
 */
export function rateStep(
  run: LessonRun,
  rating: Rating,
  times: { shownAt: Date; ratedAt: Date },
): LessonRun {
  const step = currentStep(run);
  if (step?.kind !== "practice" || step.item.kind === "quote") return run;
  const { card, event } = rateAndRecord(run.scheduler, {
    skillId: step.item.skillId,
    revision: step.item.revision,
    card: run.cards.get(step.item.skillId),
    rating,
    ...times,
    utcOffset: utcOffset(times.ratedAt),
  });
  const cards = new Map(run.cards);
  cards.set(card.cardId, card);
  const again = rating === 1 && !step.repeat;
  return {
    ...run,
    queue: again ? [...run.queue, { ...step, repeat: true }] : run.queue,
    index: run.index + 1,
    reviews: [...run.reviews, event],
    cards,
  };
}

/** Answers the quote on screen, in memory (RES-6). */
export function feedbackStep(
  run: LessonRun,
  feedback: Feedback,
  times: { shownAt: Date; givenAt: Date },
): LessonRun {
  const step = currentStep(run);
  if (step?.kind !== "practice" || step.item.kind !== "quote") return run;
  const event = recordFeedback({
    skillId: step.item.skillId,
    revision: step.item.revision,
    feedback,
    ...times,
    utcOffset: utcOffset(times.givenAt),
  });
  return { ...run, index: run.index + 1, feedback: [...run.feedback, event] };
}

/**
 * Finishes the lesson (CRS-5, CRS-9, CRS-11): in one transaction, its review
 * and resurface events and its study event, then the practised cards rebuilt
 * from their events (SCH-16). A lesson read again records nothing, and an
 * updated one only its study event with the new revision. Resolves to how
 * many items joined the user's reviews.
 */
export async function finishLesson(
  run: LessonRun,
  now: Date,
  db: DeviceDb = deviceDb(),
): Promise<number> {
  const { lesson } = run;
  if (lesson.mode === "read") return 0;
  const study = recordStudy({
    skillId: lesson.skillId,
    revision: lesson.revision,
    studiedAt: now,
    utcOffset: utcOffset(now),
  });
  const reviews = lesson.mode === "learn" ? run.reviews : [];
  const feedback = lesson.mode === "learn" ? run.feedback : [];
  const tables = [db.reviews, db.resurfaceEvents, db.resetEvents, db.studyEvents, db.cards];
  await db.transaction("rw", tables, async () => {
    // Not saved to the account until the backend confirms it (SYNC-1).
    await db.reviews.bulkAdd(reviews.map((event) => ({ ...event, unsaved: 1 as const })));
    await db.resurfaceEvents.bulkAdd(feedback.map((event) => ({ ...event, unsaved: 1 as const })));
    await db.studyEvents.add({ ...study, unsaved: 1 });
    for (const skillId of new Set(reviews.map((event) => event.skillId))) {
      await rebuildCard(run.scheduler, skillId, db);
    }
  });
  return new Set([...reviews, ...feedback].map((event) => event.skillId)).size;
}
