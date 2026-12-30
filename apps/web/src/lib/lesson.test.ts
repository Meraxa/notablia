import { createScheduler, introducedToday, RATINGS, recordStudy } from "@notablia/scheduler";
import { beforeEach, describe, expect, it } from "vitest";
import { lessonContent } from "@/kinds";
import { readCourse } from "./courses";
import {
  deviceDb,
  type ItemRow,
  recallSkill,
  resurfaceSkill,
  SOURCE_DEFAULTS,
  studySkill,
} from "./db";
import { clearAccountData, recordResets, unsavedReviewCount } from "./device-data";
import {
  continueRun,
  currentStep,
  feedbackStep,
  finishLesson,
  type LessonRun,
  openLesson,
  rateStep,
} from "./lesson";
import { readProgress, statusOf } from "./search";
import { openSession, readSourceLearning } from "./session";
import { changeSetting } from "./settings";
import { readStart } from "./start";
import { fetchEvents, markLoaded } from "./sync";

// Courses and lessons on the device (docs/architecture/courses.md).

const ACCOUNT = "account-1";
const TZ = "Europe/Berlin";
const now = new Date("2026-12-14T10:00:00Z");
const scheduler = await createScheduler();
const FEED = "course";

const concept = (itemId: string, position: number): ItemRow => ({
  feedId: FEED,
  itemId,
  position,
  revision: `sha256:${itemId}`,
  kind: "concept",
  policy: "memorize",
  content: { term: `Term ${itemId}`, body: `Body ${itemId}` },
  url: null,
});

const lesson = (itemId: string, position: number, steps: unknown[], unit?: string): ItemRow => ({
  feedId: FEED,
  itemId,
  position,
  revision: `sha256:${itemId}`,
  kind: "lesson",
  policy: "study",
  content: { title: `Lesson ${itemId}`, ...(unit ? { unit } : {}), steps },
  url: null,
});

const quote: ItemRow = {
  feedId: FEED,
  itemId: "q",
  position: 9,
  revision: "sha256:q",
  kind: "quote",
  policy: "resurface",
  content: { text: "Spacing beats massing.", work: { type: "book", title: "Memory" } },
  url: null,
};

/** A course of two lessons: the first practises a, b and the quote; the second c. Item d is in no lesson. */
async function addCourse(pausedUntil: Date | null = null) {
  await deviceDb().sources.put({
    feedId: FEED,
    url: "https://example.com/course.json",
    versionId: "v1",
    title: "How notablia works",
    author: null,
    homepage: null,
    description: null,
    license: null,
    credits: null,
    itemCount: 7,
    origin: null,
    addedAt: new Date("2026-12-01T00:00:00Z"),
    ...SOURCE_DEFAULTS,
    pausedUntil,
  });
  await deviceDb().items.bulkPut([
    lesson(
      "l1",
      0,
      [
        { type: "text", body: "Read *this*." },
        { type: "practice", item: "a" },
        { type: "quiz", question: "Not known yet" },
        { type: "practice", item: "b" },
        { type: "practice", item: "q" },
        { type: "practice", item: "gone" },
      ],
      "Basics",
    ),
    concept("a", 1),
    concept("b", 2),
    lesson("l2", 3, [{ type: "practice", item: "c" }], "Basics"),
    concept("c", 4),
    concept("d", 5),
    quote,
  ]);
}

async function open(itemId = "l1", mode: "learn" | "read" | "update" = "learn") {
  const run = await openLesson(scheduler, FEED, itemId, mode);
  if (!run) throw new Error("lesson not found");
  return run;
}

/** Answers every step: Good for concepts, unless `again` names one; Fine for quotes. */
function answerAll(run: LessonRun, again: string[] = []): LessonRun {
  let current = run;
  for (let step = currentStep(current); step; step = currentStep(current)) {
    const times = { shownAt: now, ratedAt: now, givenAt: now };
    if (step.kind === "text") current = continueRun(current);
    else if (step.item.kind === "quote") current = feedbackStep(current, "fine", times);
    else {
      const rating =
        again.includes(step.item.skillId) && !step.repeat ? RATINGS.again : RATINGS.good;
      current = rateStep(current, rating, times);
    }
  }
  return current;
}

beforeEach(() => clearAccountData());

describe("The lesson kind in the app", () => {
  it("reads a lesson and leaves out steps of a type it doesn't know (FEED-17)", () => {
    const content = lessonContent(lesson("l", 0, [{ type: "text", body: "Hi" }, { type: "poll" }]));
    expect(content).toEqual({
      title: "Lesson l",
      unit: null,
      steps: [{ type: "text", body: "Hi", image: null }],
    });
  });
});

describe("CRS-1 to CRS-3: courses on the device", () => {
  it("lists a source's lessons in order, numbered, with their units and states", async () => {
    await addCourse();
    const course = await readCourse(FEED, now);
    expect(
      course?.lessons.map(({ number, title, unit, state }) => [number, title, unit, state]),
    ).toEqual([
      [1, "Lesson l1", "Basics", "next"],
      [2, "Lesson l2", "Basics", "locked"],
    ]);
    expect(course).toMatchObject({ finished: 0, next: { itemId: "l1" }, paused: false });
  });

  it("isn't a course without lessons", async () => {
    await addCourse();
    await deviceDb()
      .items.filter((item) => item.kind === "lesson")
      .delete();
    expect(await readCourse(FEED, now)).toBeNull();
  });
});

describe("CRS-4: gated items", () => {
  it("aren't new items, aren't counted on Today and aren't drawn, until their lesson is finished", async () => {
    await addCourse();
    // Only d, which no lesson practises, is new; the gated quote isn't drawn.
    expect(await readStart(now, ACCOUNT, TZ)).toMatchObject({ newToday: 1, quotes: null });
    const session = await openSession(scheduler, now, TZ, ACCOUNT);
    expect(session.session.newItems).toEqual([recallSkill(FEED, "d")]);

    await finishLesson(answerAll(await open()), now);
    const after = await readStart(now, ACCOUNT, TZ);
    // c waits for lesson 2; the quote is drawn now, and done for today with
    // the answer the lesson gave it (RES-7).
    expect(after.quotes).toBe(0);
    expect((await openSession(scheduler, now, TZ, ACCOUNT)).session.newItems).toEqual([
      recallSkill(FEED, "d"),
    ]);
  });
});

describe("CRS-7, FEED-16: a lesson's steps", () => {
  it("shows text and practice steps, leaving out unknown steps and missing items", async () => {
    await addCourse();
    const run = await open();
    expect(run.queue.map((step) => (step.kind === "text" ? "text" : step.item.skillId))).toEqual([
      "text",
      recallSkill(FEED, "a"),
      recallSkill(FEED, "b"),
      resurfaceSkill(FEED, "q"),
    ]);
  });
});

describe("CRS-8: Again in a lesson", () => {
  it("brings an exercise back once more after the last step, and not a third time", async () => {
    await addCourse();
    let run = continueRun(await open());
    const times = { shownAt: now, ratedAt: now };
    run = rateStep(run, RATINGS.again, times);
    expect(run.queue).toHaveLength(5);
    run = rateStep(run, RATINGS.good, times);
    run = feedbackStep(run, "fine", { shownAt: now, givenAt: now });
    const repeat = currentStep(run);
    expect(repeat).toMatchObject({
      kind: "practice",
      repeat: true,
      item: { skillId: recallSkill(FEED, "a") },
    });
    run = rateStep(run, RATINGS.again, times);
    expect(run.queue).toHaveLength(5);
    expect(currentStep(run)).toBeNull();
    expect(run.reviews.map((event) => event.rating)).toEqual([1, 3, 1]);
  });
});

describe("CRS-5, CRS-6, CRS-9: finishing a lesson", () => {
  it("records nothing before it is finished (CRS-10)", async () => {
    await addCourse();
    answerAll(await open());
    expect(await unsavedReviewCount()).toBe(0);
    expect(await deviceDb().cards.count()).toBe(0);
  });

  it("records every answer and the study event together, and rebuilds the cards", async () => {
    await addCourse();
    const joined = await finishLesson(answerAll(await open(), [recallSkill(FEED, "a")]), now);
    expect(joined).toBe(3);
    const db = deviceDb();
    expect(await db.reviews.count()).toBe(3);
    expect(await db.resurfaceEvents.count()).toBe(1);
    expect(await db.studyEvents.toArray()).toEqual([
      expect.objectContaining({
        skillId: studySkill(FEED, "l1"),
        revision: "sha256:l1",
        unsaved: 1,
      }),
    ]);
    expect((await db.cards.toArray()).map((card) => card.cardId).sort()).toEqual([
      recallSkill(FEED, "a"),
      recallSkill(FEED, "b"),
    ]);
    // Each counts as introduced today, so sessions bring fewer new items (CRS-6).
    expect(introducedToday(await db.reviews.toArray(), now, TZ)).toBe(2);
    const course = await readCourse(FEED, now);
    expect(course?.lessons.map((l) => l.state)).toEqual(["finished", "next"]);
  });
});

describe("CRS-11, CRS-12: reading a lesson again", () => {
  it("records nothing for a finished lesson", async () => {
    await addCourse();
    await finishLesson(answerAll(await open()), now);
    const before = await unsavedReviewCount();
    expect(await finishLesson(answerAll(await open("l1", "read")), now)).toBe(0);
    expect(await unsavedReviewCount()).toBe(before);
  });

  it("records only a study event with the new revision for an updated lesson", async () => {
    await addCourse();
    await deviceDb().studyEvents.add(
      recordStudy({
        skillId: studySkill(FEED, "l1"),
        revision: "sha256:old",
        studiedAt: new Date("2026-12-10T10:00:00Z"),
        utcOffset: 60,
      }),
    );
    expect((await readCourse(FEED, now))?.lessons[0]?.state).toBe("updated");
    await finishLesson(answerAll(await open("l1", "update")), now);
    expect(await deviceDb().reviews.count()).toBe(0);
    expect((await readCourse(FEED, now))?.lessons[0]?.state).toBe("finished");
  });
});

describe("CRS-20: starting over with a course", () => {
  const lessonReset = (itemId: string) => ({
    skills: [studySkill(FEED, itemId)],
    revision: `sha256:${itemId}`,
  });
  const itemReset = (itemId: string) => ({
    skills: [recallSkill(FEED, itemId)],
    revision: `sha256:${itemId}`,
  });
  const later = (hours: number) => new Date(now.getTime() + hours * 3_600_000);
  const states = async () => (await readCourse(FEED, now))?.lessons.map(({ state }) => state);

  it("makes a finished lesson the next one, and its items wait for it again (CRS-4)", async () => {
    await addCourse();
    await finishLesson(answerAll(await open()), now);
    expect(await states()).toEqual(["finished", "next"]);
    await recordResets([lessonReset("l1"), itemReset("a"), itemReset("b")], later(1));
    expect(await states()).toEqual(["next", "locked"]);
    const day = later(24);
    const today = await readStart(day, ACCOUNT, TZ);
    // Only the item of no lesson is new, and the quote isn't drawn.
    expect(today).toMatchObject({ due: 0, newToday: 1, quotes: null });
    expect(today.course).toMatchObject({ finished: 0, next: { itemId: "l1" } });
    const learning = await openSession(scheduler, day, TZ, ACCOUNT);
    expect(learning.session.newItems).toEqual([recallSkill(FEED, "d")]);
  });

  it("counts a lesson that was open meanwhile and is finished afterwards (SCH-34)", async () => {
    await addCourse();
    const run = answerAll(await open());
    await recordResets([lessonReset("l1"), itemReset("a")], new Date(now.getTime() - 60_000));
    await finishLesson(run, later(1));
    expect(await states()).toEqual(["finished", "next"]);
    expect(await deviceDb().cards.get(recallSkill(FEED, "a"))).toMatchObject({ reps: 1 });
  });

  it("follows another device's reset, for an updated lesson too", async () => {
    await addCourse();
    await markLoaded();
    await deviceDb().studyEvents.add(
      recordStudy({
        ...{ skillId: studySkill(FEED, "l1"), revision: "sha256:old" },
        ...{ studiedAt: now, utcOffset: 60 },
      }),
    );
    expect(await states()).toEqual(["updated", "next"]);
    const time = later(1).toISOString();
    const reset = {
      ...{ number: 1, id: "e1", kind: "reset", skill_id: studySkill(FEED, "l1") },
      ...{ revision: "sha256:l1", rating: null, feedback: null, utc_offset: 60 },
      ...{ shown_at: time, answered_at: time },
    };
    await fetchEvents({
      save: async () => {},
      fetch: async (after) => (after === 0 ? [reset] : []),
    });
    expect(await states()).toEqual(["next", "locked"]);
  });
});

describe("CRS-19: a paused course", () => {
  it("says so", async () => {
    await addCourse(new Date("2027-01-01T00:00:00Z"));
    expect((await readCourse(FEED, now))?.paused).toBe(true);
  });
});

describe("CRS-14 to CRS-16: the course on Today", () => {
  it("shows the course with its next lesson, and leaves out a finished or paused one", async () => {
    await addCourse();
    expect((await readStart(now, ACCOUNT, TZ)).course).toMatchObject({
      feedId: FEED,
      finished: 0,
      next: { itemId: "l1", number: 1 },
    });
    await finishLesson(answerAll(await open()), now);
    await finishLesson(answerAll(await open("l2")), now);
    expect((await readStart(now, ACCOUNT, TZ)).course).toBeNull();
  });

  it("leaves out a paused course (SRC-21)", async () => {
    await addCourse(new Date("2027-01-01T00:00:00Z"));
    expect((await readStart(now, ACCOUNT, TZ)).course).toBeNull();
  });

  it("says when today's new items are used up, counting those a lesson introduced (CRS-6, CRS-15)", async () => {
    await addCourse();
    await changeSetting("new-per-day", 2);
    expect((await readStart(now, ACCOUNT, TZ)).newUsedUp).toBe(false);
    await finishLesson(answerAll(await open()), now);
    expect(await readStart(now, ACCOUNT, TZ)).toMatchObject({ newUsedUp: true, newToday: 0 });
  });

  it("offers extras in another source when a finished lesson exceeds the limit (CRS-6, SCH-21)", async () => {
    await addCourse();
    const db = deviceDb();
    const course = await db.sources.get(FEED);
    if (!course) throw new Error("course not added");
    await db.sources.put({
      ...course,
      feedId: "other",
      title: "Other",
      url: "https://example.com/other.json",
    });
    await db.items.put({ ...concept("extra", 0), feedId: "other" });
    await changeSetting("new-per-day", 1);
    expect(await readSourceLearning("other", now, ACCOUNT, TZ)).toEqual({
      kind: "ready",
      count: 1,
    });
    await finishLesson(answerAll(await open()), now);
    expect(introducedToday(await db.reviews.toArray(), now, TZ)).toBeGreaterThan(1);
    expect(await readSourceLearning("other", now, ACCOUNT, TZ)).toEqual({
      kind: "extra",
      count: 1,
    });
  });
});

describe("CRS-18: a course in Library", () => {
  it("counts its finished lessons", async () => {
    await addCourse();
    await finishLesson(answerAll(await open()), now);
    expect((await readStart(now, ACCOUNT, TZ)).sources[0]?.lessons).toEqual({
      finished: 1,
      total: 2,
    });
  });
});

describe("SEARCH-13: lessons and gated items in Search", () => {
  it("gives a lesson its number and state, and a gated item its lesson", async () => {
    await addCourse();
    const progress = await readProgress(now);
    const row = (itemId: string) => ({
      feedId: FEED,
      itemId,
      ...(itemId.startsWith("l")
        ? { kind: "lesson", policy: "study" }
        : { kind: "concept", policy: "memorize" }),
    });
    expect(statusOf(row("l2"), progress, now, TZ)).toMatchObject({
      policy: "study",
      total: 2,
      lesson: { number: 2, state: "locked" },
    });
    expect(statusOf(row("c"), progress, now, TZ)).toEqual({
      policy: "memorize",
      gatedBy: "Lesson l2",
    });
    expect(statusOf(row("d"), progress, now, TZ)).toEqual({
      policy: "memorize",
      skills: [{ skillId: recallSkill(FEED, "d"), state: "new" }],
    });
  });
});
