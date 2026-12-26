// A course from a file on the local stack, through the app's screens
// (hosted-sources.md, "How the rules are checked"): added from a file, its
// first lesson finished, updated with a newer file through the changes view,
// exported and compared with its version, then removed, after which a second
// device finds it gone with its progress. Its user is its own, so Today and
// Sources show only this course.

import { readFile } from "node:fs/promises";
import { checkFeed, fillRevisions } from "@notablia/feed";
import { type Browser, expect, type Page, test } from "@playwright/test";
import { messages } from "../../src/messages/en";
import { expectAccessible } from "../accessible";
import { accountEvents, signIn } from "../client";

type BackendModule = typeof import("../../src/lib/backend");
type DbModule = typeof import("../../src/lib/db");

const title = "Hokusai";
const m = messages.lesson;

/** The course an agent wrote, without revisions (HOST-3); the newer one adds a concept. */
function course(newer: boolean) {
  const concept = (id: string, term: string, body: string) => ({
    id,
    kind: "concept",
    policy: "memorize",
    term,
    body,
    url: `https://en.wikipedia.org/wiki/${term.replaceAll(" ", "_")}`,
  });
  return {
    format: 1,
    source: { title, author: "Claude", language: "en", description: "Hokusai in two lessons." },
    items: [
      {
        id: "lessons/born-in-edo",
        kind: "lesson",
        policy: "study",
        title: "Born in Edo",
        steps: [
          { type: "text", body: "Hokusai was born in **Edo** in 1760." },
          { type: "practice", item: "edo" },
        ],
      },
      {
        id: "lessons/the-wave",
        kind: "lesson",
        policy: "study",
        title: "The wave",
        steps: [
          { type: "text", body: "His best-known print shows a **great wave**." },
          { type: "practice", item: "wave" },
        ],
      },
      concept("edo", "Edo", "The old name of Tokyo, where Hokusai was born."),
      concept("wave", "The Great Wave", "Hokusai's woodblock print of a wave off Kanagawa."),
      ...(newer ? [concept("fuji", "Mount Fuji", "The mountain behind the Great Wave.")] : []),
    ],
  };
}

const file = (newer: boolean) => ({
  name: "hokusai.json",
  mimeType: "application/json",
  buffer: Buffer.from(JSON.stringify(course(newer), null, 2)),
});

/** Picks a file with the file picker that `button` opens (HOST-1, HOST-7). */
async function choose(page: Page, button: string, newer: boolean) {
  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: button, exact: true }).click();
  await (await chooser).setFiles(file(newer));
}

/** The source's feed and the content hash of its accepted version, as the account has them. */
function accepted(page: Page) {
  return page.evaluate(async () => {
    const url = "/src/lib/backend.ts"; // a URL on the dev server, loaded in the page
    const { backend } = (await import(url)) as BackendModule;
    const { data, error } = await backend()
      .from("subscriptions")
      .select("feed_id, feed_versions(content_hash)");
    if (error) throw new Error(error.message);
    // A subscription has one accepted version, so the embed is one object.
    const [row] = data as unknown as Array<{
      feed_id: string;
      feed_versions: { content_hash: string };
    }>;
    return row ? { feedId: row.feed_id, contentHash: row.feed_versions.content_hash } : null;
  });
}

/** What the device keeps of a feed: its source, items, cards and events (DEV-5, HOST-14). */
function onDevice(page: Page, feedId: string) {
  return page.evaluate(async (feed) => {
    const url = "/src/lib/db.ts"; // a URL on the dev server, loaded in the page
    const { deviceDb } = (await import(url)) as DbModule;
    const db = deviceDb();
    const prefix = `${feed}/`;
    return {
      source: (await db.sources.get(feed)) !== undefined,
      items: await db.items.where("feedId").equals(feed).count(),
      cards: await db.cards.where(":id").startsWith(prefix).count(),
      reviews: await db.reviews.where("skillId").startsWith(prefix).count(),
      studied: await db.studyEvents.where("skillId").startsWith(prefix).count(),
    };
  }, feedId);
}

/** A second browser profile, signed in to the same account: another device. */
async function secondDevice(browser: Browser) {
  const context = await browser.newContext(test.info().project.use);
  const page = await context.newPage();
  await page.goto("/");
  expect(await signIn(page, "E2E_FILE_COURSE")).toBeNull();
  await page.reload();
  return { context, page };
}

test("HOST-2, HOST-7, HOST-11, HOST-13, HOST-14: a course from a file is learned, updated, exported and removed for good, on every device", async ({
  page,
  browser,
}) => {
  await page.goto("/");
  expect(await signIn(page, "E2E_FILE_COURSE")).toBeNull();
  await page.reload();

  // Added from a file: its preview shows the file's name (HOST-2).
  await page.getByRole("button", { name: messages.nav.sources }).click();
  await page.getByRole("button", { name: messages.sources.addSource, exact: true }).click();
  await choose(page, messages.addSource.chooseFile, false);
  await expect(page.getByRole("heading", { name: title })).toBeVisible();
  await expect(page.getByText("hokusai.json", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: messages.preview.add, exact: true }).click();

  // Its first lesson, finished from Today (CRS-14).
  await page.getByRole("button", { name: messages.nav.today }).click();
  await expect(page.getByText(m.which(1, 2), { exact: true })).toBeVisible();
  await page.getByRole("button", { name: messages.lessons.start }).click();
  await page.getByRole("button", { name: m.continue }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Edo" })).toBeVisible();
  await expect(page.getByRole("button", { name: messages.session.showAnswer })).toBeFocused();
  await page.keyboard.press("Space");
  await expect(page.getByRole("button", { name: /^Good/ })).toBeFocused();
  await page.keyboard.press("3");
  await expect(page.getByRole("heading", { name: m.finished })).toBeVisible();
  await page.getByRole("button", { name: m.done }).click();
  // The answer and the finished lesson reach the account (SYNC-1).
  await expect.poll(async () => (await accountEvents(page)).length, { timeout: 15_000 }).toBe(2);
  const added = await accepted(page);
  if (!added) throw new Error("The course isn't subscribed.");
  const { feedId } = added;

  // A second device loads the course with its progress (SYNC-9, DEV-5).
  const other = await secondDevice(browser);
  await expect
    .poll(() => onDevice(other.page, feedId), { timeout: 15_000 })
    .toEqual({ source: true, items: 4, cards: 1, reviews: 1, studied: 1 });

  // The source's screen says where it came from, and has no Update automatically (HOST-6).
  await page.getByRole("button", { name: messages.nav.sources }).click();
  await page.getByRole("button", { name: new RegExp(`^${title}`) }).click();
  await expect(page.getByRole("heading", { level: 1, name: title })).toBeVisible();
  await expect(page.getByText(/^Added from a file on /)).toBeVisible();
  await expect(page.getByRole("switch", { name: messages.source.autoUpdate })).toHaveCount(0);
  await expectAccessible(page);

  // A newer file opens the changes view; Update accepts it (HOST-7).
  await choose(page, messages.source.updateFromFile, true);
  await expect(page.getByRole("heading", { name: messages.changes.added(1) })).toBeVisible();
  await expect(page.getByRole("button", { name: /^Mount Fuji/ })).toBeVisible();
  await page.getByRole("button", { name: messages.updates.update, exact: true }).click();
  await expect(page.getByText(messages.updates.upToDate(title))).toBeVisible();
  await expect(page.getByText(messages.preview.items(5, { study: 2, memorize: 3 }))).toBeVisible();

  // Export: the accepted version as a file named after the title, which passes
  // the checks with the version's content hash and is the newer file (HOST-11).
  const newer = course(true);
  await fillRevisions(newer);
  const written = await checkFeed(newer);
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: messages.source.export, exact: true }).click();
  const saved = await download;
  expect(saved.suggestedFilename()).toBe("hokusai.json");
  const exported = await checkFeed(JSON.parse(await readFile(await saved.path(), "utf8")));
  const version = await accepted(page);
  expect(exported.ok && exported.contentHash).toBe(version?.contentHash);
  expect(written.ok && written.contentHash).toBe(version?.contentHash);

  // Removed for good: the dialog offers Export first (HOST-12, HOST-13).
  await page.getByRole("button", { name: messages.source.remove, exact: true }).click();
  const dialog = page.getByRole("alertdialog", {
    name: messages.source.removeFileDialog.title(title),
  });
  await expect(dialog).toContainText(messages.source.removeFileDialog.body);
  await expect(dialog.getByRole("button", { name: messages.source.export })).toBeVisible();
  await expectAccessible(page);
  await dialog.getByRole("button", { name: messages.source.removeDialog.confirm }).click();
  await expect(page.getByText(messages.sources.removed(title))).toBeVisible();
  expect(await accepted(page)).toBeNull();
  expect(await accountEvents(page)).toEqual([]);
  expect(await onDevice(page, feedId)).toEqual({
    source: false,
    items: 0,
    cards: 0,
    reviews: 0,
    studied: 0,
  });

  // The second device, at its next read of the subscriptions, deletes the
  // source with its progress (HOST-14).
  await other.page.reload();
  await expect
    .poll(() => onDevice(other.page, feedId), { timeout: 15_000 })
    .toEqual({ source: false, items: 0, cards: 0, reviews: 0, studied: 0 });
  await other.context.close();
});
