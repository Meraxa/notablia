// Adding a source by URL on the local stack, through the app's screens
// (docs/architecture/sources.md, "How the rules are checked"). The feeds are
// served by the test. The E2E user is shared with tests running in parallel,
// so the checks look only at this file's feeds.
import { randomUUID } from "node:crypto";
import { expect, type Page, test } from "@playwright/test";
import { messages } from "../../src/messages/en";
import { expectAccessible } from "../accessible";
import { signIn } from "../client";
import { conceptFeed, deleteFeeds, type ServedFeed, serveFeed } from "../feeds";

const run = randomUUID();
const title = `By URL ${run}`;
let feed: ServedFeed;
let broken: ServedFeed;
let page404: ServedFeed;

test.beforeAll(async () => {
  feed = await serveFeed(await conceptFeed(title, ["One", "Two", "Three"]));
  // FEED-1: a concept needs its term.
  broken = await serveFeed(
    JSON.stringify({
      format: 1,
      source: { title: "Broken", language: "en" },
      items: [{ kind: "concept", id: "a", policy: "memorize", body: "b", revision: "sha256:x" }],
    }),
  );
  page404 = await serveFeed("<!doctype html><title>Not a feed</title>");
});

test.afterAll(async () => {
  await Promise.all([feed.close(), broken.close(), page404.close()]);
  await deleteFeeds([feed.url, broken.url, page404.url]);
});

/** Opens Add a source from the Sources tab, which may or may not list sources already. */
async function openAddSource(page: Page) {
  await page.goto("/");
  expect(await signIn(page)).toBeNull();
  await page.reload();
  await page.getByRole("button", { name: messages.nav.sources }).click();
  await page.getByRole("button", { name: messages.sources.addSource, exact: true }).click();
  await expect(
    page.getByRole("heading", { level: 1, name: messages.addSource.title }),
  ).toBeVisible();
}

const field = (page: Page) => page.getByLabel(messages.addSource.feedAddress);
const check = (page: Page) => page.getByRole("button", { name: messages.addSource.check });

test.describe
  .serial("a feed added by URL", () => {
    test("SRC-6, SRC-9: is previewed, added and listed with its items", async ({ page }) => {
      await openAddSource(page);
      await field(page).fill(feed.url);
      await check(page).click();
      await expect(page.getByRole("heading", { name: title })).toBeVisible();
      await expect(page.getByText(messages.preview.items(3, { memorize: 3 }))).toBeVisible();
      await page.getByRole("button", { name: messages.preview.add, exact: true }).click();

      const row = page.getByRole("listitem").filter({ hasText: title });
      await expect(row).toContainText(messages.sources.items(3));
    });

    test("SRC-8: can't be added again, and Back returns to the address", async ({ page }) => {
      await openAddSource(page);
      await field(page).fill(feed.url);
      await check(page).click();
      await expect(page.getByText(messages.preview.alreadyHave)).toBeVisible();
      await expect(
        page.getByRole("button", { name: messages.preview.add, exact: true }),
      ).toHaveCount(0);
      await expectAccessible(page);

      await page.getByRole("button", { name: messages.preview.back }).last().click();
      await expect(field(page)).toHaveValue(feed.url);
    });
  });

test("SRC-15: a feed with errors says so below the field, with the first error", async ({
  page,
}) => {
  await openAddSource(page);
  await field(page).fill(broken.url);
  await check(page).click();
  await expect(page.getByRole("alert")).toContainText(messages.addSource.errors.invalid);
  await expect(field(page)).toHaveValue(broken.url);
  await expect(field(page)).toHaveAttribute("aria-invalid", "true");
  await expectAccessible(page);
});

test("SRC-14: an address that serves no feed says so", async ({ page }) => {
  await openAddSource(page);
  await field(page).fill(page404.url);
  await check(page).click();
  await expect(page.getByRole("alert")).toHaveText(messages.addSource.errors["not-a-feed"]);
});

test("SRC-11: offline, adding a source says it needs a connection", async ({ page, context }) => {
  await openAddSource(page);
  await context.setOffline(true);
  await expect(page.getByText(messages.addSource.offline)).toBeVisible();
  await expect(check(page)).toBeDisabled();
  await context.setOffline(false);
  await expect(check(page)).toBeEnabled();
});
