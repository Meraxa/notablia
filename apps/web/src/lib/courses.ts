import {
  type CourseLesson,
  courseForToday,
  courseProgress,
  gatedSkills,
  type LessonState,
  lessonStates,
  type ResetEvent,
  type StudyEvent,
  studiesSinceResets,
} from "@notablia/scheduler";
import { type LessonContent, learns, lessonContent, schedules, skillsOf } from "@/kinds";
import { type DeviceDb, deviceDb, type ItemRow, isPaused, type SourceRow, studySkill } from "./db";

// Courses on the device: their lessons in order (CRS-1, CRS-2), how far the
// user is (CRS-3, CRS-17), and the items lessons gate (CRS-4).
// docs/architecture/courses.md

/** What the device knows of finished lessons. */
export interface LessonEvents {
  /** The study events that count: those after their lesson's last reset (CRS-20). */
  studies: readonly StudyEvent[];
  resets: readonly ResetEvent[];
}

/**
 * Reads which lessons are finished, of one source or of all. Only finished
 * lessons start over, so the resets of the others, thousands perhaps, stay
 * unread (DEV-17).
 */
export async function readLessonEvents(db: DeviceDb, feedId?: string): Promise<LessonEvents> {
  const studies = await (feedId === undefined
    ? db.studyEvents.toArray()
    : db.studyEvents.where("skillId").startsWith(`${feedId}/`).toArray());
  if (studies.length === 0) return { studies, resets: [] };
  const lessons = [...new Set(studies.map((event) => event.skillId))];
  const resets = await db.resetEvents.where("skillId").anyOf(lessons).toArray();
  return { studies: studiesSinceResets(studies, resets), resets };
}

/** A lesson of a course on the device, with where it stands. */
export interface DeviceLesson {
  feedId: string;
  itemId: string;
  /** Its number in the course, from 1 (CRS-1). */
  number: number;
  title: string;
  unit: string | null;
  state: LessonState;
  /** The hash of its first picture, for the next lesson's card (CRS-14); null without one. */
  picture: string | null;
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
 * A source's lessons in feed order (CRS-1), each with every skill of the items
 * its practice steps name (VOC-5). A step naming an item this app doesn't learn, or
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
        return target && schedules(target) ? skillsOf(target) : [];
      });
      const lesson = { skillId: studySkill(feedId, row.itemId), revision: row.revision, practises };
      return [{ row, content, lesson }];
    });
}

/** A course on the device with the lessons the scheduler's course functions take. */
interface BuiltCourse {
  course: DeviceCourse;
  lessons: CourseLesson[];
}

function build(
  sources: readonly SourceRow[],
  items: readonly ItemRow[],
  studies: readonly StudyEvent[],
  now: Date,
): BuiltCourse[] {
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
      picture:
        content.steps.flatMap((step) => (step.type === "text" && step.image) || [])[0]?.sha256 ??
        null,
    }));
    const course = {
      feedId: source.feedId,
      title: source.title,
      addedAt: source.addedAt,
      paused: isPaused(source, now),
      lessons,
      finished: progress.finished,
      next: progress.next === null ? null : (lessons[progress.next] ?? null),
    };
    return [{ course, lessons: plain }];
  });
}

/** The courses on the device, in the order their sources were added. */
export function coursesOf(
  sources: readonly SourceRow[],
  items: readonly ItemRow[],
  studies: readonly StudyEvent[],
  now: Date,
): DeviceCourse[] {
  return build(sources, items, studies, now).map(({ course }) => course);
}

/**
 * The course shown beside Your cards in Today (CRS-14): of the courses with a next
 * lesson and not paused, the one studied or started over last, or the one added last.
 */
export function todayCourse(
  sources: readonly SourceRow[],
  items: readonly ItemRow[],
  { studies, resets }: LessonEvents,
  now: Date,
): DeviceCourse | null {
  const built = build(sources, items, studies, now).map(({ course, lessons }) => ({
    feedId: course.feedId,
    addedAt: course.addedAt,
    paused: course.paused,
    lessons,
    course,
  }));
  return courseForToday(built, studies, resets)?.course ?? null;
}

/**
 * The skills that wait for an unfinished lesson, over every source (CRS-4),
 * each with the title of the lesson it comes with (SEARCH-13).
 */
export function gatingLessons(
  sources: readonly SourceRow[],
  items: readonly ItemRow[],
  studies: readonly StudyEvent[],
): Map<string, string> {
  const gates = new Map<string, string>();
  for (const source of sources) {
    for (const { content, lesson } of lessonsOf(source.feedId, items)) {
      for (const skill of gatedSkills([lesson], studies)) gates.set(skill, content.title);
    }
  }
  return gates;
}

/** The skills that wait for an unfinished lesson, over every source (CRS-4). */
export function gatedOn(
  sources: readonly SourceRow[],
  items: readonly ItemRow[],
  studies: readonly StudyEvent[],
): Set<string> {
  return new Set(gatingLessons(sources, items, studies).keys());
}

/**
 * What the user can learn next in each course (MEDIA-14): its next lesson
 * (CRS-2) with the items that one practises.
 */
export function nextLessonItems(
  sources: readonly SourceRow[],
  items: readonly ItemRow[],
  studies: readonly StudyEvent[],
): ItemRow[] {
  return sources.flatMap(({ feedId }) => {
    const found = lessonsOf(feedId, items);
    const plain = found.map(({ lesson }) => lesson);
    const next = found[courseProgress(plain, studies).next ?? -1];
    if (!next) return [];
    const practised = new Set(next.lesson.practises);
    const own = items.filter(
      (item) => item.feedId === feedId && skillsOf(item).some((skill) => practised.has(skill)),
    );
    return [next.row, ...own];
  });
}

/** One course as the device has it now, or null when its source has no lessons. */
export async function readCourse(
  feedId: string,
  now: Date,
  db: DeviceDb = deviceDb(),
): Promise<DeviceCourse | null> {
  const [source, items, { studies }] = await Promise.all([
    db.sources.get(feedId),
    db.items.where("feedId").equals(feedId).toArray(),
    readLessonEvents(db, feedId),
  ]);
  return source ? (coursesOf([source], items, studies, now)[0] ?? null) : null;
}
