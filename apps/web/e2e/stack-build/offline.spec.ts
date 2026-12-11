// Learning offline in a production build (docs/architecture/device-data.md,
// "How the rules are checked"): the service worker of a real build, with the
// local stack behind it (e2e/stack-build/vite.config.ts).
import { NEW_ITEMS_PER_DAY, QUOTES_PER_DAY } from "@notablia/scheduler";
import { expect, test } from "@playwright/test";
import { messages } from "../../src/messages/en";
import {
  deleteFeeds,
  previewSampleFrom,
  SAMPLE,
  SAMPLE_FEED,
  type ServedFeed,
  serveFeed,
} from "../feeds";
import { learnAll } from "../learn";
import { signInBuild } from "./sign-in";

let sample: ServedFeed;

test.beforeAll(async () => {
  sample = await serveFeed(SAMPLE_FEED);
});

test.afterAll(async () => {
  await sample.close();
  await deleteFeeds([sample.url]);
});

test("DEV-1, DEV-9: after adding the sample feed, the app starts and learns offline", async ({
  context,
  page,
}) => {
  await previewSampleFrom(context, sample);
  await signInBuild(context, page, "E2E_OFFLINE");
  await page.getByRole("button", { name: messages.today.addSample }).click();
  await page.getByRole("button", { name: messages.preview.add, exact: true }).click();
  // Back on Today once its items are on the device (SRC-9, DEV-5).
  await expect(page.getByText(String(NEW_ITEMS_PER_DAY), { exact: true })).toBeVisible();
  await page.evaluate(() => navigator.serviceWorker.ready);

  await context.setOffline(true);
  await page.reload();
  // DEV-9: Today and Sources come from the device, without the backend.
  await expect(page.getByText(String(NEW_ITEMS_PER_DAY), { exact: true })).toBeVisible();
  await page.getByRole("button", { name: messages.nav.sources }).click();
  await expect(page.getByText(SAMPLE.source.title)).toBeVisible();
  await page.getByRole("button", { name: messages.nav.today }).click();

  // DEV-1: a whole day of sessions, quotes and the done screen, offline.
  await page.getByRole("button", { name: messages.today.learn }).click();
  const learned = await learnAll(page);
  expect(learned.cards).toBe(2 * NEW_ITEMS_PER_DAY);
  expect(learned.quotes).toBe(QUOTES_PER_DAY);
  await page.getByRole("button", { name: messages.done.backToToday }).click();
  await expect(page.getByText(messages.today.nothingNow)).toBeVisible();

  // The ratings and feedback were kept: started again, still offline, nothing is left for today.
  await page.reload();
  await expect(page.getByText(messages.today.nothingNow)).toBeVisible();
});
