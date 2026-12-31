import { describe, expect, it } from "vitest";
import {
  type CourseLesson,
  courseForToday,
  courseProgress,
  gatedSkills,
  introducedToday,
  lessonStates,
  rateAndRecord,
  recordReset,
  recordStudy,
  replay,
  type StudyEvent,
  studiesSinceResets,
} from "../src/index.ts";
import { at, scheduler, TZ } from "./helpers.ts";

const lesson = (n: number, practises: string[] = [], revision = "sha256:r1"): CourseLesson => ({
  skillId: `how/lessons/${n}/study`,
  revision,
  practises,
});

const study = (n: number, studiedAt: string, revision = "sha256:r1", feed = "how"): StudyEvent =>
  recordStudy({
    skillId: `${feed}/lessons/${n}/study`,
    revision,
    studiedAt: at(studiedAt),
    utcOffset: 60,
  });

const course = [
  lesson(1, ["how/a/recall", "how/b/recall"]),
  lesson(2, ["how/c/recall", "how/q/resurface"]),
  lesson(3, ["how/d/recall"]),
];

describe("CRS-9: study events", () => {
  it("records a finished lesson with its own UUIDv7, skill, revision, time and offset", () => {
    const event = study(1, "2026-12-14T09:00");
    expect(event.id).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
    );
    expect(event).toMatchObject({
      skillId: "how/lessons/1/study",
      revision: "sha256:r1",
      studiedAt: at("2026-12-14T09:00"),
      utcOffset: 60,
    });
  });
});

describe("CRS-2: lessons in order", () => {
  it("makes the first lesson next and locks the others before any study event", () => {
    expect(lessonStates(course, [])).toEqual(["next", "locked", "locked"]);
  });

  it("finishes a lesson with a study event, and opens the first unfinished one", () => {
    expect(lessonStates(course, [study(1, "2026-12-14T09:00")])).toEqual([
      "finished",
      "next",
      "locked",
    ]);
  });

  it("finishes a lesson with a study event from any revision (CRS-12)", () => {
    const states = lessonStates(course, [study(1, "2026-12-14T09:00", "sha256:old")]);
    expect(states[0]).toBe("updated");
    expect(states[1]).toBe("next");
  });

  it("ignores study events of other courses", () => {
    expect(lessonStates(course, [study(1, "2026-12-14T09:00", "sha256:r1", "other")])).toEqual([
      "next",
      "locked",
      "locked",
    ]);
  });
});

describe("CRS-12: updated lessons", () => {
  it("is updated while its newest study event names an older revision", () => {
    const updated = [lesson(1, [], "sha256:r2")];
    expect(lessonStates(updated, [study(1, "2026-12-14T09:00")])).toEqual(["updated"]);
  });

  it("is finished again once the lesson is read to its end with the new revision", () => {
    const updated = [lesson(1, [], "sha256:r2")];
    const studies = [study(1, "2026-12-14T09:00"), study(1, "2026-12-15T09:00", "sha256:r2")];
    expect(lessonStates(updated, studies)).toEqual(["finished"]);
  });
});

describe("CRS-3: a finished course", () => {
  it("counts finished lessons, updated ones included, and has no next lesson at the end", () => {
    const studies = [
      study(1, "2026-12-14T09:00", "sha256:old"),
      study(2, "2026-12-14T09:10"),
      study(3, "2026-12-14T09:20"),
    ];
    expect(courseProgress(course, studies)).toEqual({ finished: 3, total: 3, next: null });
  });

  it("is open again when an update brings a new lesson, which can come before others", () => {
    const studies = [study(1, "2026-12-14T09:00"), study(3, "2026-12-14T09:20")];
    const updated = [lesson(1), lesson(9), lesson(3)];
    expect(courseProgress(updated, studies)).toEqual({ finished: 2, total: 3, next: 1 });
    expect(lessonStates(updated, studies)).toEqual(["finished", "next", "finished"]);
  });
});

describe("CRS-4, CRS-13: gated items", () => {
  it("gates what every unfinished lesson practises, memorized items and quotes alike", () => {
    expect([...gatedSkills(course, [])].sort()).toEqual([
      "how/a/recall",
      "how/b/recall",
      "how/c/recall",
      "how/d/recall",
      "how/q/resurface",
    ]);
  });

  it("frees a finished lesson's items, and items added to it later (CRS-13)", () => {
    const grown = [
      lesson(1, ["how/a/recall", "how/b/recall", "how/new/recall"]),
      ...course.slice(1),
    ];
    const gated = gatedSkills(grown, [study(1, "2026-12-14T09:00")]);
    expect(gated.has("how/a/recall")).toBe(false);
    expect(gated.has("how/new/recall")).toBe(false);
    expect(gated.has("how/c/recall")).toBe(true);
  });

  it("keeps an updated lesson's items free (CRS-12)", () => {
    const gated = gatedSkills(
      [lesson(1, ["how/a/recall"], "sha256:r2")],
      [study(1, "2026-12-14T09:00")],
    );
    expect(gated.size).toBe(0);
  });
});

describe("CRS-5, CRS-6: a lesson's answers", () => {
  it("count as the day's first ratings, so the next sessions bring fewer new items", () => {
    const lessonEnd = "2026-12-14T09:05";
    const events = ["how/a/recall", "how/b/recall"].map(
      (skillId) =>
        rateAndRecord(scheduler, {
          skillId,
          revision: "sha256:x",
          card: undefined,
          rating: 3,
          shownAt: at("2026-12-14T09:01"),
          ratedAt: at("2026-12-14T09:02"),
          utcOffset: 60,
        }).event,
    );
    expect(introducedToday(events, at(lessonEnd), TZ)).toBe(2);
  });

  it("rebuild the practised items' cards, so they come back in sessions (SCH-16)", () => {
    const first = rateAndRecord(scheduler, {
      skillId: "how/a/recall",
      revision: "sha256:x",
      card: undefined,
      rating: 1,
      shownAt: at("2026-12-14T09:01"),
      ratedAt: at("2026-12-14T09:02"),
      utcOffset: 60,
    });
    // Rated Again, it came back once at the lesson's end (CRS-8).
    const second = rateAndRecord(scheduler, {
      skillId: "how/a/recall",
      revision: "sha256:x",
      card: first.card,
      rating: 3,
      shownAt: at("2026-12-14T09:04"),
      ratedAt: at("2026-12-14T09:05"),
      utcOffset: 60,
    });
    const rebuilt = replay(scheduler, "how/a/recall", [second.event, first.event]);
    expect(rebuilt).toEqual(second.card);
  });
});

describe("CRS-20: starting over with a course", () => {
  const reset = (n: number, resetAt: string) =>
    recordReset({
      skillId: `how/lessons/${n}/study`,
      revision: "sha256:r1",
      resetAt: at(resetAt),
      utcOffset: 60,
    });
  const finished = [study(1, "2026-12-14T09:00", "sha256:old"), study(2, "2026-12-14T09:10")];
  const over = [reset(1, "2026-12-15T09:00"), reset(2, "2026-12-15T09:00")];

  it("makes finished and updated lessons unfinished, and gates their items again", () => {
    expect(lessonStates(course, finished)).toEqual(["updated", "finished", "next"]);
    const studies = studiesSinceResets(finished, over);
    expect(lessonStates(course, studies)).toEqual(["next", "locked", "locked"]);
    expect(courseProgress(course, studies)).toEqual({ finished: 0, total: 3, next: 0 });
    expect(gatedSkills(course, studies)).toEqual(gatedSkills(course, []));
  });

  it("counts a lesson finished after it, wherever it stands, in every order of arrival", () => {
    const later = study(2, "2026-12-15T10:00");
    for (const studies of [
      [...finished, later],
      [later, ...finished],
    ]) {
      for (const resets of [over, [...over].reverse(), [...over, reset(2, "2026-12-13T09:00")]]) {
        const counted = studiesSinceResets(studies, resets);
        expect(counted).toEqual([later]);
        expect(lessonStates(course, counted)).toEqual(["next", "finished", "locked"]);
      }
    }
  });

  it("leaves a lesson finished that the reset didn't name", () => {
    expect(studiesSinceResets(finished, [reset(2, "2026-12-15T09:00")])).toEqual([finished[0]]);
  });

  it("shows the course started over last in Today (CRS-14)", () => {
    const user = (feedId: string, lessons: CourseLesson[]) => ({
      feedId,
      addedAt: at("2026-12-01T10:00"),
      paused: false,
      lessons,
    });
    const art = user("hokusai", [
      { ...lesson(1), skillId: "hokusai/lessons/1/study" },
      { ...lesson(2), skillId: "hokusai/lessons/2/study" },
    ]);
    const other = study(1, "2026-12-14T12:00", "sha256:r1", "hokusai");
    const studies = [...finished, other];
    const courses = [user("how", course), art];
    expect(courseForToday(courses, studies)?.feedId).toBe("hokusai");
    expect(courseForToday(courses, studiesSinceResets(studies, over), over)?.feedId).toBe("how");
  });
});

describe("CRS-14: the course Today shows", () => {
  const user = (feedId: string, addedAt: string, lessons: CourseLesson[], paused = false) => ({
    feedId,
    addedAt: at(addedAt),
    paused,
    lessons,
  });
  const hokusai = (n: number) => ({ ...lesson(n), skillId: `hokusai/lessons/${n}/study` });
  const how = user("how", "2026-12-01T10:00", course);
  const art = user("hokusai", "2026-12-10T10:00", [hokusai(1), hokusai(2)]);

  it("is the course added most recently before any study event", () => {
    expect(courseForToday([how, art], [])?.feedId).toBe("hokusai");
  });

  it("is the course with the newest study event", () => {
    expect(courseForToday([how, art], [study(1, "2026-12-14T09:00")])?.feedId).toBe("how");
    const later = recordStudy({
      skillId: "hokusai/lessons/1/study",
      revision: "sha256:r1",
      studiedAt: at("2026-12-14T10:00"),
      utcOffset: 60,
    });
    expect(courseForToday([how, art], [study(1, "2026-12-14T09:00"), later])?.feedId).toBe(
      "hokusai",
    );
  });

  it("leaves out paused and finished courses, and is null without an open one", () => {
    const studies = [
      study(1, "2026-12-14T09:00"),
      study(2, "2026-12-14T09:10"),
      study(3, "2026-12-14T09:20"),
    ];
    expect(courseForToday([how, art], studies)?.feedId).toBe("hokusai");
    expect(courseForToday([how, { ...art, paused: true }], studies)).toBeNull();
    expect(courseForToday([], [])).toBeNull();
  });
});
