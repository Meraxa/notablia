// Learning offline in a production build (docs/architecture/device-data.md,
// "How the rules are checked"): the service worker of a real build, with the
// local stack behind it (e2e/stack-build/vite.config.ts).
import { NEW_ITEMS_PER_DAY, QUOTES_PER_DAY } from "@notablia/scheduler";
import { expect, test } from "@playwright/test";
import { messages } from "../../src/messages/en";
import {
  deleteFeeds,
  openCommonFeed,
  previewAs,
  SCIENCE,
  type ServedFeed,
  serveFeed,
} from "../feeds";
import { learnAll } from "../learn";
import { signInBuild } from "./sign-in";

// Today's quotes: the feed has fewer than QUOTES_PER_DAY (RES-1).
const QUOTES = Math.min(QUOTES_PER_DAY, SCIENCE.policies.resurface ?? 0);
let science: ServedFeed;

test.beforeAll(async () => {
  science = await serveFeed(SCIENCE.body);
});

test.afterAll(async () => {
  await science.close();
  await deleteFeeds([science.url]);
});

test("DEV-1, DEV-9, ACC-11: after adding a common feed, the app starts and learns offline, and saves once back online", async ({
  context,
  page,
}) => {
  await previewAs(context, SCIENCE.url, science);
  await signInBuild(context, page, "E2E_OFFLINE");
  await openCommonFeed(page, SCIENCE);
  await page.getByRole("button", { name: messages.preview.add, exact: true }).click();
  // Back on Today once its items are on the device (SRC-9, DEV-5).
  await expect(page.getByText(String(NEW_ITEMS_PER_DAY), { exact: true })).toBeVisible();
  await page.evaluate(() => navigator.serviceWorker.ready);

  await context.setOffline(true);
  await page.reload();
  // DEV-9: Today and Sources come from the device, without the backend.
  await expect(page.getByText(String(NEW_ITEMS_PER_DAY), { exact: true })).toBeVisible();
  await page.getByRole("button", { name: messages.nav.sources }).click();
  await expect(page.getByText(SCIENCE.title)).toBeVisible();
  await page.getByRole("button", { name: messages.nav.today }).click();

  // DEV-1: a whole day of sessions, quotes and the done screen, offline.
  await page.getByRole("button", { name: messages.today.learn }).click();
  const learned = await learnAll(page);
  expect(learned.cards).toBe(2 * NEW_ITEMS_PER_DAY);
  expect(learned.quotes).toBe(QUOTES);
  await page.getByRole("button", { name: messages.done.backToToday }).click();
  await expect(page.getByText(messages.today.nothingNow)).toBeVisible();

  // The ratings and feedback were kept: started again, still offline, nothing is left for today.
  await page.reload();
  await expect(page.getByText(messages.today.nothingNow)).toBeVisible();

  // SYNC-11, ACC-11: offline, they wait on the device, and signing out warns.
  const answers = 2 * NEW_ITEMS_PER_DAY + QUOTES;
  await page.getByRole("button", { name: messages.nav.account }).click();
  await expect(page.getByText(messages.sync.offline(answers))).toBeVisible();
  await page.getByRole("button", { name: messages.signedIn.signOut }).click();
  await expect(page.getByRole("alertdialog")).toContainText(messages.signOutWarning.body(answers));
  await page.getByRole("button", { name: messages.dialog.cancel }).click();

  // SYNC-1, SYNC-8: back online, they reach the account, and signing out asks nothing.
  await context.setOffline(false);
  await expect(page.getByText(messages.sync.saved)).toBeVisible({ timeout: 15_000 });
  await page.getByRole("button", { name: messages.signedIn.signOut }).click();
  await expect(
    page.getByRole("button", { name: messages.signIn.continueWithGoogle }),
  ).toBeVisible();
  await expect(page.getByRole("alertdialog")).toHaveCount(0);
});
