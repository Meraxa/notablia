// Learning offline in a production build (docs/architecture/device-data.md,
// "How the rules are checked"): the service worker of a real build, with the
// local stack behind it (e2e/stack-build/vite.config.ts).
import { NEW_ITEMS_PER_DAY } from "@notablia/scheduler";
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
  await page.getByRole("button", { name: messages.start.addSample }).click();
  await page.getByRole("button", { name: messages.preview.add, exact: true }).click();
  // The start screen lists it once its items are on the device (SRC-9, DEV-5).
  await expect(page.getByRole("listitem").filter({ hasText: SAMPLE.source.title })).toContainText(
    messages.start.items(SAMPLE.items.length),
  );
  await page.evaluate(() => navigator.serviceWorker.ready);

  await context.setOffline(true);
  await page.reload();
  // DEV-9: the start screen comes from the device, without the backend.
  await expect(page.getByText(SAMPLE.source.title)).toBeVisible();
  await expect(page.getByText(String(NEW_ITEMS_PER_DAY), { exact: true })).toBeVisible();

  // DEV-1: a whole session and the done screen, offline.
  await page.getByRole("button", { name: messages.start.learn }).click();
  expect(await learnAll(page)).toBe(2 * NEW_ITEMS_PER_DAY);
  await expect(page.getByText(messages.done.rated(2 * NEW_ITEMS_PER_DAY))).toBeVisible();
  await page.getByRole("button", { name: messages.done.backToStart }).click();
  await expect(page.getByText(messages.start.nothingNow)).toBeVisible();

  // The ratings were kept: started again, still offline, nothing is left for today.
  await page.reload();
  await expect(page.getByText(messages.start.nothingNow)).toBeVisible();
});
