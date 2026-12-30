import { expect, type Page, test } from "@playwright/test";
import { messages } from "../../src/messages/en";
import {
  accountPopover,
  closePanel,
  openAccountMenu,
  openSource,
  ratingButton,
  searchField,
  searchResult,
  startLearning,
} from "../home";
import { giveSource, removeSource } from "./days";
import { cardsOnDevice, device, readStore, readyOffline } from "./device";
import { signInBuild } from "./sign-in";

const USER = "E2E_MARKS";
const FEED = "9f68f50c-78f1-4cc7-9e45-4179eb98554c";
const pairs = [
  ["one", "eins"],
  ["two", "zwei"],
  ["three", "drei"],
] as const;
const m = messages.session;

test.beforeAll(() =>
  giveSource(
    USER,
    FEED,
    "Numbers",
    pairs.map(([word, translation]) => ({
      id: word,
      kind: "vocab",
      content: { word, translation, language: "en", translationLanguage: "de" },
    })),
  ),
);
test.afterAll(() => removeSource(FEED));

const mark = (page: Page) => page.keyboard.press("Control+Enter");
const show = (page: Page) => page.getByRole("button", { name: m.showAnswer });

async function card(page: Page, pair: number) {
  const [word, translation] = pairs[pair] ?? [];
  await expect(
    page.getByRole("heading", { level: 1, name: new RegExp(`^(${word}|${translation})$`) }),
  ).toBeVisible();
  await expect(show(page)).toBeFocused();
}

async function rate(page: Page) {
  await page.keyboard.press("Space");
  await expect(ratingButton(page, 3)).toBeFocused();
  await page.keyboard.press("4");
}

async function searchWord(page: Page, word: string) {
  await searchField(page).fill(word);
  await searchResult(page, word).click();
}

test("SCH-27, SCH-30, SCH-31, VOC-32: devices mark and rate each other's words offline", async ({
  browser,
  context,
  page,
}) => {
  const other = await device(browser);
  try {
    const phone = await other.newPage();
    await signInBuild(context, page, USER);
    await signInBuild(other, phone, USER);
    await Promise.all([readyOffline(page), readyOffline(phone)]);
    await Promise.all([context.setOffline(true), other.setOffline(true)]);

    await startLearning(page).click();
    await card(page, 0);
    await mark(page);
    await card(page, 1);
    await expect(page.getByRole("status").filter({ hasText: m.wontBeAsked("one") })).toBeVisible();
    await rate(page);
    await card(page, 2);
    await expect(page.getByRole("button", { name: m.undo })).toHaveCount(0);

    await startLearning(phone).click();
    await card(phone, 0);
    await rate(phone);
    await card(phone, 1);
    await mark(phone);
    await card(phone, 2);
    for (const devicePage of [page, phone]) {
      await devicePage.getByRole("button", { name: m.endSession }).click();
      await expect(startLearning(devicePage)).toBeVisible();
      expect(await readStore(devicePage, "reviews")).toHaveLength(1);
      expect(await readStore(devicePage, "markEvents")).toHaveLength(2);
    }

    await Promise.all([context.setOffline(false), other.setOffline(false)]);
    for (const devicePage of [page, phone]) {
      await openAccountMenu(devicePage);
      await expect(accountPopover(devicePage).getByText(messages.sync.saved)).toBeVisible();
    }
    for (const devicePage of [page, phone]) {
      await devicePage.reload();
      await expect.poll(async () => (await readStore(devicePage, "markEvents")).length).toBe(4);
      await expect.poll(async () => (await readStore(devicePage, "reviews")).length).toBe(2);
    }
    expect(await cardsOnDevice(page)).toEqual(await cardsOnDevice(phone));
    await context.setOffline(true);
    for (const word of ["two", "one"]) {
      await searchWord(page, word);
      await expect(page.getByText(messages.search.status.marked, { exact: true })).toBeVisible();
    }
    await page.keyboard.press("Escape");
    // The source's list has the marks of both devices (SRC-29, SRC-31).
    const list = messages.sourceItems;
    await openSource(page, "Numbers");
    const panel = page.getByRole("dialog", { name: "Numbers", exact: true });
    await panel.getByRole("radio", { name: list.stateCount(list.states.known, 2) }).click();
    await expect(panel.locator("button[id^=source-item-]")).toHaveText([/^one/, /^two/]);
    await panel.getByRole("button", { name: /^one\b/ }).click();
    await expect(panel.getByText(messages.search.status.marked, { exact: true })).toBeVisible();
    await closePanel(page);
    await searchWord(page, "one");
    await page.getByRole("button", { name: messages.search.learnAgain }).click();
    await expect(page.getByRole("button", { name: messages.search.learnAgain })).toHaveCount(0);
    await expect(page.locator(":focus")).toContainText(/Next review/);
    expect(await readStore(page, "markEvents")).toHaveLength(6);
    expect(await cardsOnDevice(page)).toEqual(await cardsOnDevice(phone));
  } finally {
    await other.close();
  }
});
