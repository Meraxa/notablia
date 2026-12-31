// Selecting several items of a source, in a production build
// (docs/architecture/sources.md, "How the rules are checked").
import { expect, type Page, test } from "@playwright/test";
import { messages } from "../../src/messages/en";
import { expectAccessible } from "../accessible";
import { accountPopover, openAccountMenu, openSource, selectName } from "../home";
import { giveSource, removeSource } from "./days";
import { cardsOnDevice, device, learnSome, readStore, readyOffline } from "./device";
import { signInBuild } from "./sign-in";

const FEED = "0f3b7f0e-6f0a-4a51-8f0e-7f1f0a6d1c42";
const TITLE = "A few numbers";
const NUMBERS = [
  ["one", "eins"],
  ["two", "zwei"],
  ["three", "drei"],
  ["four", "vier"],
  ["five", "fünf"],
] as const;
const m = messages.selectItems;
const list = messages.sourceItems;

test.beforeAll(() =>
  giveSource(
    "E2E_SELECT",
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

const panel = (page: Page) => page.getByRole("dialog");
const filter = (page: Page) => panel(page).getByRole("textbox", { name: list.filter });
const says = (page: Page, text: string) =>
  expect(panel(page).getByRole("status").filter({ hasText: text })).toBeVisible();
const state = (page: Page, name: keyof typeof list.states, count: number) =>
  panel(page).getByRole("radio", { name: list.stateCount(list.states[name], count) });
const button = (page: Page, name: string) => panel(page).getByRole("button", { name, exact: true });

async function pick(page: Page, word: string) {
  await filter(page).fill(word);
  await panel(page).getByRole("checkbox", { name: word }).click();
}

test("SRC-41 to SRC-46, SCH-32, SYNC-17: words are filtered, marked, undone and started over offline, and reach the other device", async ({
  browser,
  context,
  page,
}) => {
  const other = await device(browser);
  try {
    const phone = await other.newPage();
    await signInBuild(context, page, "E2E_SELECT");
    await signInBuild(other, phone, "E2E_SELECT");
    await Promise.all([readyOffline(page), readyOffline(phone)]);
    await context.setOffline(true);
    await learnSome(page, 1, "4");

    await openSource(page, TITLE);
    await button(page, selectName(0)).click();
    for (const word of ["one", "two", "three"]) await pick(page, word);
    await says(page, m.selected(3));
    await expect(panel(page).getByText(m.hidden(2))).toBeVisible();
    await expectAccessible(page);
    const mark = panel(page).getByRole("button", { name: messages.session.neverAskAgain });
    // A double click, whose second click lands on what took the button's place.
    const undo = button(page, messages.session.undo);
    const place = await mark.boundingBox();
    if (!place) throw new Error("The button isn't on the page");
    await page.mouse.move(place.x + place.width - 20, place.y + place.height / 2);
    await page.mouse.down();
    await page.mouse.up();
    await expect(undo).toBeVisible();
    expect(await undo.evaluate((element) => element.matches(":hover"))).toBe(true);
    await page.mouse.down({ clickCount: 2 });
    await page.mouse.up({ clickCount: 2 });
    await says(page, m.done.mark(3));
    expect(await readStore(page, "marked")).toHaveLength(6);
    await undo.click();
    await says(page, m.selected(3));
    expect(await readStore(page, "marked")).toHaveLength(0);
    await mark.click();
    await says(page, m.done.mark(3));

    // The first word was learned today, and is new again.
    await pick(page, "one");
    await button(page, m.more).click();
    await page.getByRole("button", { name: messages.startOver.action, exact: true }).click();
    const question = page.getByRole("alertdialog", { name: "Start over with “one”?" });
    await expect(question).toContainText(
      messages.startOver.text({ name: "one", items: 1, schedules: 1, marks: 1 }),
    );
    await question.getByRole("button", { name: messages.startOver.action }).click();
    await says(page, m.doneWith.reset("one"));
    await filter(page).fill("");
    await expect(state(page, "neverAsked", 2)).toBeVisible();
    await expect(state(page, "notStarted", 3)).toBeVisible();
    expect(await readStore(page, "cards")).toHaveLength(0);
    expect(await readStore(page, "resetEvents")).toHaveLength(2);
    // Its rating stays in the history (STAT-15).
    expect(await readStore(page, "reviews")).toHaveLength(1);
    await page.keyboard.press("Escape");

    await context.setOffline(false);
    await openAccountMenu(page);
    await expect(accountPopover(page).getByText(messages.sync.saved)).toBeVisible();
    await phone.reload();
    await expect.poll(async () => (await readStore(phone, "resetEvents")).length).toBe(2);
    await openSource(phone, TITLE);
    await state(phone, "neverAsked", 2).click();
    await expect(panel(phone).locator("button[id^=source-item-]")).toHaveText([/^two/, /^three/]);
    await expect(state(phone, "notStarted", 3)).toBeVisible();
    expect(await cardsOnDevice(phone)).toEqual(await cardsOnDevice(page));
  } finally {
    await other.close();
  }
});
