// Courses: study events (CRS-9), lessons in order (CRS-2, CRS-3, CRS-12),
// the items lessons gate (CRS-4, CRS-13) and the course Today shows (CRS-14).
// docs/architecture/courses.md
import { compareMoments, type ResetEvent, uuidv7 } from "./events.ts";

/** A finished lesson (CRS-9). It has no card: it is only recorded. */
export interface StudyEvent {
  /** UUIDv7, so IDs sort by creation time. */
  id: string;
  /** The lesson's skill, `<feed ID>/<item ID>/study` (KIND-7). */
  skillId: string;
  /** The lesson's revision when it was finished (FEED-6). */
  revision: string;
  studiedAt: Date;
  /** The device's offset from UTC when it was finished, in minutes east of UTC (DEV-13). */
  utcOffset: number;
}

/** Records finishing a lesson, or reading an updated lesson to its end (CRS-9, CRS-11). */
export function recordStudy(input: Omit<StudyEvent, "id">): StudyEvent {
  return { id: uuidv7(input.studiedAt), ...input };
}

/** A lesson of a course, in the course's order (CRS-1). */
export interface CourseLesson {
  /** The lesson's skill, `<feed ID>/<item ID>/study`. */
  skillId: string;
  /** The revision the user accepted. */
  revision: string;
  /** The skills of the items its practice steps name (FEED-16). */
  practises: readonly string[];
}

/** Where a lesson stands for the user (CRS-2, CRS-12). */
export type LessonState = "finished" | "updated" | "next" | "locked";

/**
 * The study events that count (CRS-20): those after their lesson's last reset,
 * in the order of SYNC-6. The functions below take only these.
 */
export function studiesSinceResets(
  studies: readonly StudyEvent[],
  resets: readonly ResetEvent[],
): readonly StudyEvent[] {
  if (resets.length === 0) return studies;
  const last = new Map<string, ResetEvent>();
  for (const reset of resets) {
    const seen = last.get(reset.skillId);
    if (!seen || compareMoments(reset.resetAt, reset.id, seen.resetAt, seen.id) > 0) {
      last.set(reset.skillId, reset);
    }
  }
  return studies.filter((study) => {
    const reset = last.get(study.skillId);
    return !reset || compareMoments(study.studiedAt, study.id, reset.resetAt, reset.id) > 0;
  });
}

/** Each lesson's newest study event, by skill. */
function newestStudies(studies: readonly StudyEvent[]): Map<string, StudyEvent> {
  const newest = new Map<string, StudyEvent>();
  for (const study of studies) {
    const seen = newest.get(study.skillId);
    if (
      !seen ||
      study.studiedAt.getTime() > seen.studiedAt.getTime() ||
      (study.studiedAt.getTime() === seen.studiedAt.getTime() && study.id > seen.id)
    ) {
      newest.set(study.skillId, study);
    }
  }
  return newest;
}

/**
 * Each lesson's state, in order (CRS-2, CRS-12): finished with a study event
 * from any revision, and updated when the newest names another revision than
 * the accepted one; the first unfinished lesson is next, the others locked.
 */
export function lessonStates(
  lessons: readonly CourseLesson[],
  studies: readonly StudyEvent[],
): LessonState[] {
  const newest = newestStudies(studies);
  let nextFound = false;
  return lessons.map((lesson) => {
    const study = newest.get(lesson.skillId);
    if (study) return study.revision === lesson.revision ? "finished" : "updated";
    if (nextFound) return "locked";
    nextFound = true;
    return "next";
  });
}

/** How far the user is in a course (CRS-3, CRS-17, CRS-18). */
export interface CourseProgress {
  /** Lessons finished, updated ones included. */
  finished: number;
  total: number;
  /** The next lesson's place in the course, from 0; null when the course is finished. */
  next: number | null;
}

export function courseProgress(
  lessons: readonly CourseLesson[],
  studies: readonly StudyEvent[],
): CourseProgress {
  const states = lessonStates(lessons, studies);
  const next = states.indexOf("next");
  return {
    finished: states.filter((state) => state === "finished" || state === "updated").length,
    total: lessons.length,
    next: next === -1 ? null : next,
  };
}

/**
 * The skills that wait for a lesson (CRS-4): those a lesson practises until
 * it is finished. They are no new items, aren't counted and aren't drawn.
 * An item added to a finished lesson isn't gated (CRS-13).
 */
export function gatedSkills(
  lessons: readonly CourseLesson[],
  studies: readonly StudyEvent[],
): Set<string> {
  const finished = new Set(studies.map((study) => study.skillId));
  const gated = new Set<string>();
  for (const lesson of lessons) {
    if (finished.has(lesson.skillId)) continue;
    for (const skill of lesson.practises) gated.add(skill);
  }
  return gated;
}

/** A course the user has, for the course Today shows (CRS-14). */
export interface UserCourse {
  feedId: string;
  addedAt: Date;
  /** Whether its source is paused (SRC-21). */
  paused: boolean;
  lessons: readonly CourseLesson[];
}

/**
 * The course Today shows (CRS-14): of the courses with a next lesson and not
 * paused, the one studied or started over last, or, before any, the one added
 * most recently. Null when there is none.
 */
export function courseForToday<T extends UserCourse>(
  courses: readonly T[],
  studies: readonly StudyEvent[],
  resets: readonly ResetEvent[] = [],
): T | null {
  const newest = new Map<string, number>();
  const add = (skillId: string, at: Date) =>
    newest.set(skillId, Math.max(newest.get(skillId) ?? -Infinity, at.getTime()));
  for (const { skillId, studiedAt } of studies) add(skillId, studiedAt);
  for (const { skillId, resetAt } of resets) add(skillId, resetAt);
  const lastStudied = (course: T) =>
    Math.max(-Infinity, ...course.lessons.map((lesson) => newest.get(lesson.skillId) ?? -Infinity));
  const open = courses.filter(
    (course) => !course.paused && courseProgress(course.lessons, studies).next !== null,
  );
  open.sort((a, b) => lastStudied(b) - lastStudied(a) || b.addedAt.getTime() - a.addedAt.getTime());
  return open[0] ?? null;
}
