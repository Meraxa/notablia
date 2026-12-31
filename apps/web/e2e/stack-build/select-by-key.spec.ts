// Selecting items with the keyboard alone, and a page closed while many are
// stored, in a production build (docs/architecture/sources.md, "How the rules
// are checked").
import { expect, type Locator, type Page, test } from "@playwright/test";
import { messages } from "../../src/messages/en";
import { librarySource, openAdd, openSource, selectName, startLearning } from "../home";
import { readStore } from "./device";
import { signInBuild } from "./sign-in";

const m = messages.selectItems;
const list = messages.sourceItems;

const panel = (page: Page) => page.getByRole("dialog");
const filter = (page: Page) => panel(page).getByRole("textbox", { name: list.filter });
const says = (page: Page, text: string) =>
  expect(panel(page).getByRole("status").filter({ hasText: text })).toBeVisible();
const button = (page: Page, name: string) => panel(page).getByRole("button", { name, exact: true });

/** Presses Tab, or Shift+Tab, until the control has the focus. */
async function tabTo(page: Page, control: Locator, key: "Tab" | "Shift+Tab" = "Tab") {
  for (let i = 0; i < 80; i++) {
    if (await control.evaluate((element) => element === document.activeElement)) return;
    await page.keyboard.press(key);
  }
  throw new Error(`${control} isn't reached with ${key}`);
}

test("SRC-42 to SRC-46, DEV-21: with the keyboard alone, 23 words are marked and taken back; a page closed while storing keeps all or nothing", async ({
  context,
  page,
}) => {
  test.slow();
  await signInBuild(context, page, "E2E_SELECT_KEYS");
  const title = "Many notes";
  const note = (name: string, index: number) => ({
    id: `${name}-${index}`,
    kind: "concept",
    policy: "memorize",
    term: `${name} ${index}`,
    body: `An explanation for ${name} ${index}.`,
  });
  const items = [
    ...Array.from({ length: 23 }, (_, index) => note("rare", index + 1)),
    ...Array.from({ length: 1500 }, (_, index) => note("page", index + 1)),
  ];
  await openAdd(page);
  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: messages.addSource.chooseFile, exact: true }).click();
  await (await chooser).setFiles({
    name: "many-notes.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify({ format: 1, source: { title, language: "en" }, items })),
  });
  await page.getByRole("button", { name: messages.preview.add, exact: true }).click();
  await expect(librarySource(page, title)).toBeVisible();
  await expect(startLearning(page)).toBeVisible();

  // From here on, only keys.
  await librarySource(page, title).focus();
  await page.keyboard.press("Enter");
  await expect(panel(page)).toBeVisible();
  await tabTo(page, button(page, selectName(0)));
  await page.keyboard.press("Enter");
  await expect(panel(page).getByRole("heading", { name: m.title })).toBeFocused();
  await tabTo(page, filter(page));
  await page.keyboard.type("rare");
  await tabTo(page, button(page, m.selectAll(23)));
  await page.keyboard.press("Enter");
  await says(page, m.selected(23));
  await page.keyboard.press("Control+Enter");
  await says(page, m.done.mark(23));
  expect(await readStore(page, "marked")).toHaveLength(23);
  await expect(panel(page).locator(":focus")).toHaveCount(1);
  await tabTo(page, button(page, messages.session.undo), "Shift+Tab");
  await page.keyboard.press("Enter");
  await says(page, m.selected(23));
  expect(await readStore(page, "marked")).toHaveLength(0);
  await expect(panel(page).getByRole("checkbox", { checked: true })).toHaveCount(23);
  // Arrow keys and Escape stay the panel's and the browser's.
  await page.keyboard.press("Escape");
  await expect(librarySource(page, title)).toBeFocused();

  // The page goes away in the middle of storing all of them.
  await context.setOffline(true);
  await openSource(page, title);
  await button(page, selectName(23)).click();
  await filter(page).fill("");
  await button(page, m.selectAll(1523)).click();
  await says(page, m.selected(1523));
  const cdp = await context.newCDPSession(page);
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: 6 });
  await panel(page).getByRole("button", { name: messages.session.neverAskAgain }).click();
  await says(page, m.saving(1523));
  await page.close();
  await context.setOffline(false);
  const again = await context.newPage();
  await again.goto("/");
  await expect(librarySource(again, title)).toBeVisible();
  const marked = (await readStore(again, "marked")).length;
  expect([0, 1523]).toContain(marked);
  // 23 marks and 23 takings back came before.
  expect(await readStore(again, "markEvents")).toHaveLength(46 + marked);
  // The selection lived in the page (SRC-43).
  await openSource(again, title);
  await expect(button(again, selectName(0))).toBeVisible();
});
