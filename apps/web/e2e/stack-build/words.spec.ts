// Two days with words in a production build, the second one offline
// (docs/architecture/vocabulary.md, "How the rules are checked").
import { expect, type Page, test } from "@playwright/test";
import { messages } from "../../src/messages/en";
import {
  BEHIND,
  DAY,
  giveSource,
  MINUTE,
  removeSource,
  setBehind,
  shiftClock,
  storedRatings,
} from "./days";
import { signInBuild } from "./sign-in";

const m = messages.session;
const w = messages.word;

// The source's ID decides which direction of a word comes first and when it is
// typed (VOC-2, VOC-6). With this one, "board game" starts from English and "advice" from German, and
// "board game" is typed the second and third time it is asked for from German:
// the second time it would be said, which needs a connection (VOC-22).
const FEED = "721332b3-8961-4484-a062-64752c6f2c5b";
const WORDS = [
  { id: "board-game", word: "board game", translation: "Brettspiel" },
  { id: "advice", word: "advice", translation: "Rat" },
];
const languages = { language: "en", translationLanguage: "de" };
const FROM_ENGLISH = w.direction("understand", languages);
const FROM_GERMAN = w.direction("produce", languages);

let userId: string;

test.beforeAll(async () => {
  userId = await giveSource(
    "E2E_WORDS",
    FEED,
    "English vocabulary",
    WORDS.map(({ id, ...pair }) => ({ id, kind: "vocab", content: { ...pair, ...languages } })),
  );
});

test.afterAll(() => removeSource(FEED));

/** Opens a session from Today. */
const learn = (page: Page) =>
  page.getByRole("button", { name: messages.today.learn, exact: true }).click();

const continueButton = (page: Page) => page.getByRole("button", { name: w.continue, exact: true });

/** The card shows `front` in `direction`, to be answered as a flip card or by typing. */
async function expectCard(page: Page, front: string, direction: string, way: "flip" | "type") {
  await expect(page.getByRole("heading", { level: 1, name: front, exact: true })).toBeVisible();
  await expect(page.getByText(direction, { exact: true })).toBeVisible();
  await expect(
    way === "flip"
      ? page.getByRole("button", { name: m.showAnswer })
      : page.getByRole("textbox", { name: w.typeIt("en") }),
  ).toBeFocused();
}

/** Turns a flip card over, finds `back` on it and rates it with `key`. */
async function flip(page: Page, back: string, key: "1" | "4") {
  await page.keyboard.press("Space");
  await expect(page.getByRole("button", { name: /^Good/ })).toBeFocused();
  await expect(page.getByText(back, { exact: true })).toBeVisible();
  await page.keyboard.press(key);
}

/** Types an answer and checks it with the Enter key. */
async function type(page: Page, answer: string) {
  await page.keyboard.type(answer);
  await page.keyboard.press("Enter");
  await expect(continueButton(page)).toBeFocused();
}

/** The day is done: nothing is left on Today, not even the words' other directions. */
async function expectDone(page: Page) {
  await expect(page.getByRole("heading", { level: 1, name: messages.done.title })).toBeVisible();
  await page.getByRole("button", { name: messages.done.backToToday }).click();
  await expect(page.getByText(messages.today.nothingNow)).toBeVisible();
}

test("VOC-1 to VOC-4, VOC-6, VOC-9 to VOC-11: words come in one direction a day, and are typed right and wrong, offline", async ({
  context,
  page,
}) => {
  await context.addInitScript(shiftClock, BEHIND);
  await page.goto("/");
  await setBehind(page, DAY + 5 * MINUTE);
  await signInBuild(context, page, "E2E_WORDS");

  // VOC-2, VOC-3: each word comes in its first direction only.
  await learn(page);
  await expectCard(page, "board game", FROM_ENGLISH, "flip");
  await flip(page, "Brettspiel", "4");
  await expectCard(page, "Rat", FROM_GERMAN, "flip");
  await flip(page, "advice", "4");
  await expectDone(page);

  await page.evaluate(() => navigator.serviceWorker.ready);
  await context.setOffline(true);
  await page.reload();
  await expect(page.getByText(messages.today.nothingNow)).toBeVisible();

  // VOC-4: the next day, the second directions, in the order the first ones were learned.
  await setBehind(page, 5 * MINUTE);
  await page.reload();
  await learn(page);
  await expectCard(page, "Brettspiel", FROM_GERMAN, "flip");
  await flip(page, "board game", "1");
  await expectCard(page, "advice", FROM_ENGLISH, "flip");
  await flip(page, "Rat", "4");

  // VOC-6, VOC-9, VOC-11: the forgotten word comes back to be typed. A wrong
  // answer is Again.
  await expectCard(page, "Brettspiel", FROM_GERMAN, "type");
  await type(page, "game board");
  await expect(page.getByText(w.notQuite, { exact: true })).toBeVisible();
  await expect(page.getByText(w.youTyped("game board"))).toBeVisible();
  await expect(page.getByText("board game", { exact: true })).toBeVisible();

  // The rating is stored already. The app is closed and opened again once the
  // word is due, and the way to practise stays the same.
  await setBehind(page, 0);
  await page.reload();
  await learn(page);
  await expectCard(page, "Brettspiel", FROM_GERMAN, "type");

  // VOC-10, VOC-11: capitals and hyphens don't matter. A right answer is Good.
  await type(page, "Board-Game");
  await expect(page.getByText(w.right, { exact: true })).toBeVisible();
  await page.keyboard.press("Enter");
  await expectCard(page, "Brettspiel", FROM_GERMAN, "flip");
  await flip(page, "board game", "4");
  await expectDone(page);

  // SYNC-1: back online, every rating reaches the account.
  await context.setOffline(false);
  await page.getByRole("button", { name: messages.nav.account }).click();
  await expect(page.getByText(messages.sync.saved)).toBeVisible({ timeout: 15_000 });
  expect(await storedRatings(userId, FEED)).toEqual([
    ["board-game/understand", 4],
    ["advice/produce", 4],
    ["board-game/produce", 1],
    ["advice/understand", 4],
    ["board-game/produce", 1],
    ["board-game/produce", 3],
    ["board-game/produce", 4],
  ]);
});
