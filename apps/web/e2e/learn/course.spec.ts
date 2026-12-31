// A course on the local stack, through the app's screens (courses.md, "How
// the rules are checked"): the sample feed's first lesson finished with one
// exercise missed, its answers on the account and its items in the next
// session, the second lesson left halfway, and the first read again. The test
// serves the sample, as the docs site serves it; its user is its own, so Today
// shows only this course.

import { checkFeed, type LessonItem } from "@notablia/feed";
import { QUOTES_PER_DAY } from "@notablia/scheduler";
import { expect, type Page, test } from "@playwright/test";
import { messages } from "../../src/messages/en";
import { expectAccessible } from "../accessible";
import { accountEvents, signIn } from "../client";
import {
  deleteFeeds,
  openCommonFeed,
  previewAs,
  SAMPLE,
  type ServedFeed,
  serveFeed,
} from "../feeds";
import {
  homeSection,
  lessonsLine,
  librarySource,
  openSource,
  ratingButton,
  startLearning,
} from "../home";
import { learnAll } from "../learn";

const m = messages.lesson;
let sample: ServedFeed;
/** The sample's lessons, in course order (CRS-1), and its first two. */
let lessons: LessonItem[];
let first: LessonItem;
let second: LessonItem;
/** Today's quotes (RES-1): one that a lesson practises waits for its lesson (CRS-4). */
let quotes: number;

test.beforeAll(async () => {
  sample = await serveFeed(SAMPLE.body);
  const check = await checkFeed(JSON.parse(SAMPLE.body));
  if (!check.ok) throw new Error("The sample feed fails its checks.");
  lessons = check.learnable.filter((item): item is LessonItem => item.kind === "lesson");
  const [one, two] = lessons;
  if (!one || !two) throw new Error("The sample course has fewer than two lessons.");
  [first, second] = [one, two];
  const practised = new Set(
    lessons.flatMap(({ steps }) =>
      steps.flatMap((step) => (step.type === "practice" ? step.item : [])),
    ),
  );
  const open = check.learnable.filter(
    (item) => item.policy === "resurface" && !practised.has(item.id),
  );
  quotes = Math.min(QUOTES_PER_DAY, open.length);
});

test.afterAll(async () => {
  await sample.close();
  await deleteFeeds([sample.url]);
});

/** The lesson's bar of the steps done (CRS-7). */
function expectSteps(page: Page, done: number, total: number) {
  return expect(page.getByRole("progressbar", { name: m.stepsDone })).toHaveAttribute(
    "aria-valuetext",
    m.steps(done, total),
  );
}

/** Turns the card on screen over and rates it, as in a session (SCH-1). */
async function rate(page: Page, term: string, key: "1" | "3") {
  await expect(page.getByRole("heading", { level: 1, name: term })).toBeVisible();
  await expect(page.getByRole("button", { name: messages.session.showAnswer })).toBeFocused();
  await page.keyboard.press("Space");
  await expect(ratingButton(page, 3)).toBeFocused();
  await page.keyboard.press(key);
}

/** A row of the Lessons card (CRS-17). */
function lessonRow(page: Page, number: number, title: string) {
  return page.getByRole("button", { name: messages.lessons.row(number, title) });
}

test("CRS-2, CRS-4, CRS-5, CRS-7 to CRS-11, CRS-14, CRS-16 to CRS-18, CRS-20, HOME-7, HOME-13, SRC-47 to SRC-49: a course's first lesson is finished and comes back in sessions, the second is left, the first is read again, and the course is started over", async ({
  page,
}) => {
  await previewAs(page, SAMPLE.url, sample);
  await page.goto("/");
  expect(await signIn(page, "E2E_COURSE")).toBeNull();
  await page.reload();
  await openCommonFeed(page, SAMPLE);
  await page.getByRole("button", { name: messages.preview.add, exact: true }).click();

  // Today offers the course's first lesson (CRS-14). Its concepts wait for
  // their lessons, so only its quotes are left to learn (CRS-4).
  const today = homeSection(page, "today");
  await expect(today.getByText(messages.home.nextLesson(1, lessons.length))).toBeVisible();
  await expect(today.getByRole("heading", { name: first.title, exact: true })).toBeVisible();
  await expect(
    today.getByText(messages.home.whatTheyAre(0, 0, quotes), { exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: messages.lessons.start, exact: true }).click();

  // One step at a time, with a bar of the steps done (CRS-7).
  await expectSteps(page, 0, first.steps.length);
  await expect(page.getByText(m.which(1, lessons.length), { exact: true })).toBeVisible();
  await expectAccessible(page);
  await page.getByRole("button", { name: m.continue }).click();
  // Missed: it comes back once more at the end, one step more (CRS-8).
  await rate(page, "Spaced repetition", "1");
  await expectSteps(page, 2, first.steps.length + 1);
  await page.getByRole("button", { name: m.continue }).click();
  await rate(page, "Retrieval practice", "3");
  await page.getByRole("button", { name: m.continue }).click();
  // The quote, answered as in a session (RES-6).
  await expect(page.getByRole("button", { name: messages.session.feedback.fine })).toBeFocused();
  await page.keyboard.press("2");
  await expect(page.getByText(`${m.which(1, lessons.length)} · ${m.onceMore}`)).toBeVisible();
  await expectSteps(page, first.steps.length, first.steps.length + 1);
  await rate(page, "Spaced repetition", "3");

  // Finished: the two concepts and the quote join the reviews (CRS-9).
  await expect(page.getByRole("heading", { name: m.finished })).toBeVisible();
  await expect(page.getByText(m.joined(3))).toBeVisible();
  await expect(page.getByRole("button", { name: m.nextLesson })).toBeVisible();
  await expectAccessible(page);

  // Each answer in order, the missed one twice, and the study event reach the
  // account (CRS-5, CRS-9, SYNC-1). Skills without their feed ID (KIND-7).
  // The study event is usually recorded in the millisecond of the last answer,
  // and events of the same millisecond are numbered by their random IDs
  // (SYNC-3), so its place among the answers isn't fixed.
  const answers = async () => {
    const events = (await accountEvents(page)).map(({ kind, skill_id, rating, feedback }) => [
      kind,
      skill_id.slice(skill_id.indexOf("/") + 1),
      rating ?? feedback,
    ]);
    return {
      answers: events.filter(([kind]) => kind !== "study"),
      study: events.filter(([kind]) => kind === "study"),
    };
  };
  await expect.poll(answers, { timeout: 15_000 }).toEqual({
    answers: [
      ["review", "spaced-repetition/recall", 1],
      ["review", "retrieval-practice/recall", 3],
      ["resurface", "quotes/ebbinghaus-spacing/resurface", "fine"],
      ["review", "spaced-repetition/recall", 3],
    ],
    study: [["study", `${first.id}/study`, null]],
  });

  // Back on Today, the next lesson is the second (CRS-2), and the next
  // session brings the first lesson's concepts back (SCH-11).
  await page.getByRole("button", { name: m.done }).click();
  await expect(today.getByText(messages.home.nextLesson(2, lessons.length))).toBeVisible();
  await expect(today.getByRole("heading", { name: second.title, exact: true })).toBeVisible();
  await startLearning(page).click();
  const learned = await learnAll(page);
  expect([...new Set(learned.terms)].sort()).toEqual(["Retrieval practice", "Spaced repetition"]);
  await page.getByRole("button", { name: messages.done.backToHome }).click();
  // Nothing left for sessions, but a lesson is (CRS-16).
  await expect(today.getByText(messages.home.done)).toBeVisible();
  await expect(startLearning(page)).toHaveCount(0);

  // The second lesson, left halfway, isn't finished (CRS-10).
  await page.getByRole("button", { name: messages.lessons.continue, exact: true }).click();
  await expectSteps(page, 0, second.steps.length);
  await page.getByRole("button", { name: m.continue }).click();
  await rate(page, "The four ratings", "3");
  await expectSteps(page, 2, second.steps.length);
  await page.getByRole("button", { name: m.leave }).click();
  const leave = page.getByRole("alertdialog", { name: m.leaveDialog.title });
  await expect(leave).toContainText(m.leaveDialog.body);
  await expectAccessible(page);
  await leave.getByRole("button", { name: m.leaveDialog.leave }).click();
  await expect(today.getByText(messages.home.nextLesson(2, lessons.length))).toBeVisible();

  // Library says how far the course is (CRS-18); its panel lists the
  // lessons with their states, the locked ones disabled (CRS-17).
  await expect(librarySource(page, SAMPLE.title)).toContainText(lessonsLine(1, lessons.length));
  await openSource(page, SAMPLE.title);
  await expect(
    page.getByRole("dialog").getByText(messages.lessons.progress(1, lessons.length)),
  ).toBeVisible();
  await expect(lessonRow(page, 1, first.title)).toContainText(messages.lessons.states.finished);
  await expect(lessonRow(page, 2, second.title)).toContainText(messages.lessons.states.next);
  for (const [index, lesson] of lessons.slice(2).entries()) {
    const row = lessonRow(page, index + 3, lesson.title);
    await expect(row).toContainText(messages.lessons.states.locked);
    await expect(row).toBeDisabled();
  }
  await expectAccessible(page);

  // The first lesson read again: each exercise with its answer at once,
  // without ratings or feedback (CRS-11).
  await lessonRow(page, 1, first.title).click();
  await expect(page.getByText(`${m.which(1, lessons.length)} · ${m.readingAgain}`)).toBeVisible();
  for (let done = 0; done < first.steps.length; done++) {
    await expectSteps(page, done, first.steps.length);
    await expect(page.getByRole("button", { name: messages.session.showAnswer })).toHaveCount(0);
    await expect(ratingButton(page, 3)).toHaveCount(0);
    await expect(page.getByRole("button", { name: messages.session.feedback.fine })).toHaveCount(0);
    await page.getByRole("button", { name: m.continue }).click();
  }
  await expect(page.getByRole("heading", { name: m.endOfLesson })).toBeVisible();
  await expect(page.getByText(m.readAgain)).toBeVisible();
  await page.getByRole("button", { name: m.done }).click();

  // Back in the course's panel, which the lesson was opened from: the first
  // is still the only one finished, and the second starts from the beginning
  // (CRS-10).
  await expect(
    page.getByRole("dialog").getByText(messages.lessons.progress(1, lessons.length)),
  ).toBeVisible();
  await page.getByRole("button", { name: messages.lessons.continue, exact: true }).click();
  await expect(page.getByText(m.which(2, lessons.length), { exact: true })).toBeVisible();
  await expectSteps(page, 0, second.steps.length);

  // Started over, the course begins with its first lesson again (SRC-47 to
  // SRC-49, CRS-20); its concepts and its quote wait for it (CRS-4).
  await page.getByRole("button", { name: m.leave }).click();
  await leave.getByRole("button", { name: m.leaveDialog.leave }).click();
  const panel = page.getByRole("dialog", { name: SAMPLE.title, exact: true });
  await panel.getByRole("button", { name: messages.startOver.action, exact: true }).click();
  const question = page.getByRole("alertdialog", {
    name: messages.startOver.source.title(SAMPLE.title),
  });
  await expect(question).toContainText(
    messages.startOver.source.text({ schedules: 2, lessons: 1, marks: 0 }),
  );
  await expectAccessible(page);
  await question.getByRole("button", { name: messages.startOver.action }).click();
  await expect(panel.getByText(messages.startOver.source.done(SAMPLE.title))).toBeVisible();
  await expect(panel.getByRole("heading", { level: 1, name: SAMPLE.title })).toBeFocused();
  await expect(panel.getByText(messages.lessons.progress(0, lessons.length))).toBeVisible();
  await expect(panel.getByRole("button", { name: messages.startOver.action })).toHaveCount(0);
  await expect
    .poll(async () =>
      (await accountEvents(page))
        .filter(({ kind }) => kind === "reset")
        .map(({ skill_id }) => skill_id.slice(skill_id.indexOf("/") + 1))
        .sort(),
    )
    .toEqual(["retrieval-practice/recall", "spaced-repetition/recall", `${first.id}/study`].sort());

  await panel.getByRole("button", { name: messages.lessons.start, exact: true }).click();
  await expectSteps(page, 0, first.steps.length);
  await page.getByRole("button", { name: m.continue }).click();
  await rate(page, "Spaced repetition", "3");
  await page.getByRole("button", { name: m.continue }).click();
  await rate(page, "Retrieval practice", "3");
  await page.getByRole("button", { name: m.continue }).click();
  await page.getByRole("button", { name: messages.session.feedback.fine }).click();
  await expect(page.getByRole("heading", { name: m.finished })).toBeVisible();
  await expect(page.getByText(m.joined(3))).toBeVisible();
  await page.getByRole("button", { name: m.done }).click();
  await expect(panel.getByText(messages.lessons.progress(1, lessons.length))).toBeVisible();
});
