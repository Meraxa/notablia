import {
  type CourseLesson,
  courseProgress,
  gatedSkills,
  type LessonState,
  lessonStates,
  type StudyEvent,
} from "@notablia/scheduler";
import { type LessonContent, learns, lessonContent, schedules, skillOf } from "@/kinds";
import { type DeviceDb, deviceDb, type ItemRow, isPaused, type SourceRow, studySkill } from "./db";

// Courses on the device: their lessons in order (CRS-1, CRS-2), how far the
// user is (CRS-3, CRS-17), and the items lessons gate (CRS-4).
// docs/architecture/courses.md

/** A lesson of a course on the device, with where it stands. */
export interface DeviceLesson {
  feedId: string;
  itemId: string;
  /** Its number in the course, from 1 (CRS-1). */
  number: number;
  title: string;
  unit: string | null;
  state: LessonState;
}

/** A source with lessons (CRS-1). */
export interface DeviceCourse {
  feedId: string;
  title: string;
  addedAt: Date;
  /** Its source is paused (CRS-19). */
  paused: boolean;
  lessons: DeviceLesson[];
  /** Finished lessons, updated ones included (CRS-17). */
  finished: number;
  /** The next lesson, or null when the course is finished (CRS-2, CRS-3). */
  next: DeviceLesson | null;
}

interface FoundLesson {
  row: ItemRow;
  content: LessonContent;
  lesson: CourseLesson;
}

/**
 * A source's lessons in feed order (CRS-1), each with the skills of the items
 * its practice steps name. A step naming an item this app doesn't learn, or
 * doesn't schedule, practises nothing (FEED-16).
 */
function lessonsOf(feedId: string, items: readonly ItemRow[]): FoundLesson[] {
  const own = items.filter((item) => item.feedId === feedId);
  const byId = new Map(own.map((item) => [item.itemId, item]));
  return own
    .filter((item) => item.policy === "study" && learns(item))
    .sort((a, b) => a.position - b.position)
    .flatMap((row) => {
      const content = lessonContent(row);
      if (!content) return [];
      const practises = content.steps.flatMap((step) => {
        const target = step.type === "practice" ? byId.get(step.item) : undefined;
        return target && schedules(target) ? [skillOf(target)] : [];
      });
      const lesson = { skillId: studySkill(feedId, row.itemId), revision: row.revision, practises };
      return [{ row, content, lesson }];
    });
}

/** The courses on the device, in the order their sources were added. */
export function coursesOf(
  sources: readonly SourceRow[],
  items: readonly ItemRow[],
  studies: readonly StudyEvent[],
  now: Date,
): DeviceCourse[] {
  return sources.flatMap((source) => {
    const found = lessonsOf(source.feedId, items);
    if (found.length === 0) return [];
    const plain = found.map(({ lesson }) => lesson);
    const states = lessonStates(plain, studies);
    const progress = courseProgress(plain, studies);
    const lessons = found.map(({ row, content }, index) => ({
      feedId: source.feedId,
      itemId: row.itemId,
      number: index + 1,
      title: content.title,
      unit: content.unit,
      state: states[index] ?? "locked",
    }));
    return [
      {
        feedId: source.feedId,
        title: source.title,
        addedAt: source.addedAt,
        paused: isPaused(source, now),
        lessons,
        finished: progress.finished,
        next: progress.next === null ? null : (lessons[progress.next] ?? null),
      },
    ];
  });
}

/** The skills that wait for an unfinished lesson, over every source (CRS-4). */
export function gatedOn(
  sources: readonly SourceRow[],
  items: readonly ItemRow[],
  studies: readonly StudyEvent[],
): Set<string> {
  const gated = new Set<string>();
  for (const source of sources) {
    const lessons = lessonsOf(source.feedId, items).map(({ lesson }) => lesson);
    for (const skill of gatedSkills(lessons, studies)) gated.add(skill);
  }
  return gated;
}

/** One course as the device has it now, or null when its source has no lessons. */
export async function readCourse(
  feedId: string,
  now: Date,
  db: DeviceDb = deviceDb(),
): Promise<DeviceCourse | null> {
  const [source, items, studies] = await Promise.all([
    db.sources.get(feedId),
    db.items.where("feedId").equals(feedId).toArray(),
    db.studyEvents.toArray(),
  ]);
  return source ? (coursesOf([source], items, studies, now)[0] ?? null) : null;
}
