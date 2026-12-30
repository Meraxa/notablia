// A day with words the user already knows, in a production build
// (docs/architecture/scheduling.md, "How the rules are checked").
import { expect, type Page, test } from "@playwright/test";
import { messages } from "../../src/messages/en";
import {
  homeSection,
  librarySource,
  ratingButton,
  searchField,
  searchResult,
  startLearning,
} from "../home";
import { BEHIND, giveSource, MINUTE, removeSource, setBehind, shiftClock } from "./days";
import { readStore, today } from "./device";
import { signInBuild } from "./sign-in";

const USER = "E2E_MARK_WORDS";
const TITLE = "Numbers to twelve";
const FEED = "5b0c3f5e-3a0e-4f5b-9c0a-1d2f6b7a8c94";
const NUMBERS = [
  ["one", "eins"],
  ["two", "zwei"],
  ["three", "drei"],
  ["four", "vier"],
  ["five", "fünf"],
  ["six", "sechs"],
  ["seven", "sieben"],
  ["eight", "acht"],
  ["nine", "neun"],
  ["ten", "zehn"],
  ["eleven", "elf"],
  ["twelve", "zwölf"],
] as const;
const m = messages.session;

test.beforeAll(() =>
  giveSource(
    USER,
    FEED,
    TITLE,
    NUMBERS.map(([word, translation]) => ({
      id: word,
      kind: "vocab",
      content: { word, translation, language: "en", translationLanguage: "de" },
    })),
  ),
);
test.afterAll(() => removeSource(FEED));

/** The card asks for this word, in the direction its ID gives it (VOC-2). */
async function expectWord(page: Page, [word, translation]: readonly [string, string]) {
  await expect(
    page.getByRole("heading", { level: 1, name: new RegExp(`^(${word}|${translation})$`) }),
  ).toBeVisible();
}

const mark = (page: Page) => page.keyboard.press("Control+Enter");
const line = (page: Page, word: string) =>
  page.getByRole("status").filter({ hasText: m.wontBeAsked(word) });

/** Turns a new word over and rates it. */
async function rate(page: Page, word: readonly [string, string], key: "3" | "4") {
  await expectWord(page, word);
  await expect(page.getByRole("button", { name: m.showAnswer })).toBeFocused();
  await page.keyboard.press("Space");
  await expect(ratingButton(page, 3)).toBeFocused();
  await page.keyboard.press(key);
}

test("SCH-25 to SCH-31: words marked in a session make room for the next ones, and one is taken back", async ({
  context,
  page,
}) => {
  await context.addInitScript(shiftClock, BEHIND);
  await page.goto("/");
  await setBehind(page, 15 * MINUTE);
  await signInBuild(context, page, USER);
  await expect(librarySource(page, TITLE)).toBeVisible();
  expect(await today(page)).toContain(messages.home.whatTheyAre(0, 10, 0));

  await startLearning(page).click();
  const [one, two, three, ...rest] = NUMBERS;
  await rate(page, one, "3");

  // SCH-28: the next word comes at once, and Undo brings the marked one back.
  // In a low window, the page scrolls to the line, and keeps Show answer.
  await expectWord(page, two);
  await page.setViewportSize({ width: 1280, height: 600 });
  await mark(page);
  await expectWord(page, three);
  await expect(page.getByRole("button", { name: m.showAnswer })).toBeFocused();
  await expect(line(page, "two")).toBeInViewport({ ratio: 1 });
  await expect(page.getByRole("button", { name: m.showAnswer })).toBeInViewport({ ratio: 1 });
  await expect(line(page, "two").locator("[lang=en]")).toHaveText("two");
  await page.getByRole("button", { name: m.undo }).click();
  await expectWord(page, two);
  await expect(page.getByRole("button", { name: m.showAnswer })).toBeFocused();
  await expect(line(page, "two")).toHaveCount(0);
  await mark(page);
  await expect(line(page, "two")).toBeVisible();

  // SCH-27: "eleven" takes the place of "two".
  for (const word of [three, ...rest.slice(0, -1)]) await rate(page, word, "4");
  // "one" is back in its learning steps. Marked, it gives its place to "twelve".
  await expectWord(page, one);
  await mark(page);
  await rate(page, NUMBERS[11], "4");
  await expect(page.getByRole("heading", { level: 1, name: messages.done.title })).toBeVisible();
  await expect(page.getByText(messages.done.wentThrough(11))).toBeVisible();
  await expect(page.getByRole("button", { name: m.undo })).toHaveCount(0);
  await page.getByRole("button", { name: messages.done.backToHome }).click();

  // SCH-26: neither waits in Your cards, and both are known.
  await expect(homeSection(page, "today").getByText(messages.home.done)).toBeVisible();
  const states = (known: number, learning: number) =>
    messages.library.detail(null, { known, learning, all: 12 }, 12);
  await expect(librarySource(page, TITLE)).toContainText(states(2, 10));
  expect(await readStore(page, "markEvents")).toHaveLength(8);

  // SCH-31: a quarter of an hour later, "one" is taken back and due.
  await setBehind(page, 0);
  await page.reload();
  await expect(homeSection(page, "today").getByText(messages.home.done)).toBeVisible();
  await searchField(page).fill("one");
  await searchResult(page, "one").click();
  await expect(page.getByText(messages.search.status.marked, { exact: true })).toBeVisible();
  await page.getByRole("button", { name: messages.search.learnAgain }).click();
  await expect(page.locator(":focus")).toContainText(messages.search.status.due);
  await expect(page.getByText(messages.search.status.marked, { exact: true })).toHaveCount(0);
  await page.reload();
  expect(await today(page)).toContain(messages.home.whatTheyAre(1, 0, 0));
  await expect(librarySource(page, TITLE)).toContainText(states(1, 11));
  await startLearning(page).click();
  await expectWord(page, one);
});
