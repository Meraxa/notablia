import { createScheduler, RATINGS, rateAndRecord } from "@notablia/scheduler";
import { expect, test } from "@playwright/test";
import type * as DeviceModule from "../../src/lib/db";
import { messages } from "../../src/messages/en";
import { signIn } from "../client";
import { librarySource, openAdd, openSource } from "../home";

const title = "Chapters in order";
const m = messages.sourceItems;

test("SRC-35, SRC-37: accepted versions and synced states update an open list and detail", async ({
  page,
}) => {
  await page.goto("/");
  expect(await signIn(page, "E2E_BROWSE_LIVE")).toBeNull();
  await page.reload();
  await openAdd(page);
  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: messages.addSource.chooseFile, exact: true }).click();
  await (await chooser).setFiles({
    name: "chapters.json",
    mimeType: "application/json",
    buffer: Buffer.from(
      JSON.stringify({
        format: 1,
        source: { title, language: "en" },
        items: [1, 2, 3].map((n) => ({
          id: `chapter-${n}`,
          kind: "concept",
          policy: "memorize",
          term: `Chapter ${n}`,
          body: `An explanation for chapter ${n}.`,
        })),
      }),
    ),
  });
  await page.getByRole("button", { name: messages.preview.add, exact: true }).click();
  await openSource(page, title);
  const panel = page.getByRole("dialog", { name: title, exact: true });
  const rows = panel.locator("button[id^=source-item-]");
  const before = panel.getByRole("radio", { name: m.stateCount(m.states.notStarted, 3) });
  await before.click();
  await panel.getByRole("button", { name: /^Chapter 2\b/ }).click();
  const heading = panel.getByRole("heading", { name: "Chapter 2", exact: true });
  await expect(heading).toBeFocused();

  const { feedId, revision } = await page.evaluate(async () => {
    const path = "/src/lib/db.ts"; // Load the app's instance from the dev server, inside the browser.
    const { deviceDb } = (await import(path)) as typeof DeviceModule;
    const item = await deviceDb()
      .items.filter(({ itemId }) => itemId === "chapter-2")
      .first();
    if (!item) throw new Error("Missing chapter");
    return item;
  });
  const scheduler = await createScheduler();
  const now = new Date();
  const { card } = rateAndRecord(scheduler, {
    skillId: `${feedId}/chapter-2/recall`,
    revision,
    card: undefined,
    shownAt: now,
    ratedAt: now,
    rating: RATINGS.easy,
    utcOffset: 0,
  });
  // Sync writes the rebuilt card in one transaction. The detail is not in Not started any more.
  await page.evaluate(async (card) => {
    const path = "/src/lib/db.ts"; // Load the app's instance from the dev server, inside the browser.
    const { deviceDb } = (await import(path)) as typeof DeviceModule;
    await deviceDb().cards.put(card);
  }, card);
  await expect(panel.getByText(/^Next review /)).toBeVisible();
  await expect(heading).toBeFocused();
  await heading.press("ArrowRight");
  await expect(panel.getByRole("heading", { name: "Chapter 3", exact: true })).toBeVisible();

  async function acceptLocally(change: "edit" | "remove" | "unsupported") {
    await page.evaluate(
      async ({ feedId, change }) => {
        const path = "/src/lib/db.ts"; // Use the app's database instance on the dev server.
        const { deviceDb } = (await import(path)) as typeof DeviceModule;
        const db = deviceDb();
        await db.transaction("rw", db.sources, db.items, async () => {
          if (change === "remove") {
            await db.items.delete([feedId, "chapter-3"]);
          } else if (change === "unsupported") {
            await db.items.update([feedId, "chapter-1"], { kind: "timeline" });
          } else {
            const item = await db.items.get([feedId, "chapter-3"]);
            if (!item) throw new Error("Missing chapter");
            await db.items.put({
              ...item,
              position: 0,
              revision: "changed-chapter",
              content: { ...item.content, term: "Updated chapter" },
            });
            await db.items.update([feedId, "chapter-1"], { position: 2 });
          }
          await db.sources.update(feedId, { versionId: `version-${change}` });
        });
      },
      { feedId, change },
    );
  }
  await acceptLocally("edit");
  await expect(panel.getByRole("heading", { name: "Updated chapter", exact: true })).toBeVisible();
  await expect(panel.getByText("1 of 2", { exact: true })).toBeVisible();
  await panel.getByRole("button", { name: messages.nav.back, exact: true }).click();
  await expect(rows).toHaveText([/^Updated chapter/, /^Chapter 1/]);
  await expect(panel.getByRole("heading", { name: m.title, exact: true })).toBeFocused();
  await panel.getByRole("button", { name: /^Updated chapter\b/ }).click();
  await acceptLocally("remove");
  await expect(rows).toHaveText([/^Chapter 1/]);
  await panel.getByRole("button", { name: /^Chapter 1\b/ }).click();
  await acceptLocally("unsupported");
  await expect(panel.getByRole("heading", { name: m.title, exact: true })).toBeVisible();
  await expect(rows).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(librarySource(page, title)).toContainText("1 of 1 known");
});
