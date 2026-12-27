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
import {
  accountPopover,
  homeSection,
  librarySource,
  openAccountMenu,
  signOutItem,
  startLearning,
} from "../home";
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
  const today = homeSection(page, "today");
  const counts = today.getByText(messages.home.whatTheyAre(0, NEW_ITEMS_PER_DAY, QUOTES));
  // Back on Today once its items are on the device (SRC-9, DEV-5).
  await expect(counts).toBeVisible();
  await page.evaluate(() => navigator.serviceWorker.ready);

  await context.setOffline(true);
  await page.reload();
  // DEV-9: Today and Library come from the device, without the backend.
  await expect(counts).toBeVisible();
  await expect(librarySource(page, SCIENCE.title)).toBeVisible();

  // DEV-1: a whole day of sessions, quotes and the done screen, offline.
  await startLearning(page).click();
  const learned = await learnAll(page);
  expect(learned.cards).toBe(2 * NEW_ITEMS_PER_DAY);
  expect(learned.quotes).toBe(QUOTES);
  await page.getByRole("button", { name: messages.done.backToHome }).click();
  await expect(today.getByText(messages.home.done)).toBeVisible();

  // The ratings and feedback were kept: started again, still offline, nothing is left for today.
  await page.reload();
  await expect(today.getByText(messages.home.done)).toBeVisible();

  // SYNC-11, ACC-11: offline, they wait on the device, and signing out warns.
  const answers = 2 * NEW_ITEMS_PER_DAY + QUOTES;
  await openAccountMenu(page);
  await expect(accountPopover(page).getByText(messages.sync.offline(answers))).toBeVisible();
  await signOutItem(page).click();
  await expect(page.getByRole("alertdialog")).toContainText(messages.signOutWarning.body(answers));
  await page.getByRole("button", { name: messages.dialog.cancel }).click();

  // SYNC-1, SYNC-8: back online, they reach the account, and signing out asks nothing.
  await context.setOffline(false);
  await openAccountMenu(page);
  await expect(accountPopover(page).getByText(messages.sync.saved)).toBeVisible({
    timeout: 15_000,
  });
  await signOutItem(page).click();
  await expect(
    page.getByRole("button", { name: messages.signIn.continueWithGoogle }),
  ).toBeVisible();
  await expect(page.getByRole("alertdialog")).toHaveCount(0);
});
