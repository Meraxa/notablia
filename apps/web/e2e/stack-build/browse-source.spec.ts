import { expect, test } from "@playwright/test";
import { messages } from "../../src/messages/en";
import { closePanel, librarySource, openAdd, openSource, searchField, searchResult } from "../home";
import { eventsOnDevice, readyOffline } from "./device";
import { signInBuild } from "./sign-in";

const title = "Browse a book";
const m = messages.sourceItems;

test("SRC-28 to SRC-39: browse offline from a cold start, keep the list and restore keyboard focus", async ({
  context,
  page,
}) => {
  await signInBuild(context, page, "E2E_BROWSE");
  const notes = Array.from({ length: 105 }, (_, index) => ({
    id: `page-${index + 1}`,
    kind: "concept",
    policy: "memorize",
    term: `Page ${index + 1}`,
    body: `An explanation for item ${index + 1}.`,
  }));
  await openAdd(page);
  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: messages.addSource.chooseFile, exact: true }).click();
  await (await chooser).setFiles({
    name: "browse-a-book.json",
    mimeType: "application/json",
    buffer: Buffer.from(
      JSON.stringify({ format: 1, source: { title, language: "en" }, items: notes }),
    ),
  });
  await page.getByRole("button", { name: messages.preview.add, exact: true }).click();
  await expect(librarySource(page, title)).toBeVisible();
  await readyOffline(page);
  await context.setOffline(true);
  await page.reload();
  await openSource(page, title);
  const panel = page.getByRole("dialog", { name: title, exact: true });
  const rows = panel.locator("button[id^=source-item-]");
  const field = panel.getByRole("textbox", { name: m.filter });
  const row = (n: number) => rows.filter({ has: page.getByText(`Page ${n}`, { exact: true }) });
  const position = (n: number) => panel.getByText(m.position(n, 105), { exact: true });
  await expect(rows).toHaveCount(50);
  await field.fill("page");
  await field.press("ArrowLeft");
  await expect(field).toBeFocused();
  const all = panel.getByRole("radio", { name: m.stateCount(m.states.all, 105) });
  await all.focus();
  // The group chooses where the focus arrives while the key is still down, as a person presses it.
  await all.press("ArrowRight", { delay: 100 });
  const notStarted = panel.getByRole("radio", { name: m.stateCount(m.states.notStarted, 105) });
  await expect(notStarted).toBeChecked();
  await panel.getByRole("button", { name: messages.search.showMore }).click();
  await expect(rows).toHaveCount(100);
  await expect(row(51)).toBeFocused();

  await row(100).focus();
  const top = await panel.evaluate((element) => element.scrollTop);
  await row(100).press("Enter");
  await expect(position(100)).toBeVisible();
  const heading = panel.getByRole("heading", { name: "Page 100", exact: true });
  await expect(heading).toBeFocused();
  await heading.press("ArrowRight");
  await expect(position(101)).toBeVisible();
  const next = panel.getByRole("button", { name: m.next, exact: true });
  await next.focus();
  await next.press("ArrowRight");
  await expect(position(102)).toBeVisible();
  await page.goBack();
  await expect(row(100)).toBeFocused();
  await expect(rows).toHaveCount(100);
  await expect(field).toHaveValue("page");
  await expect(notStarted).toBeChecked();
  expect(await panel.evaluate((element) => element.scrollTop)).toBe(top);

  await row(100).press("Space");
  await panel.getByRole("button", { name: messages.nav.back, exact: true }).click();
  await expect(row(100)).toBeFocused();
  await row(100).press("Enter");
  await page.keyboard.press("Escape");
  await expect(panel).toHaveCount(0);
  await expect(librarySource(page, title)).toBeFocused();
  expect(await eventsOnDevice(page)).toBe(0);

  await page.reload();
  await searchField(page).click();
  await expect(searchResult(page, "Page 100")).toBeVisible();
  await page.keyboard.press("Escape");
  await openSource(page, title);
  await expect(field).toHaveValue("");
  await closePanel(page);
});
