// A first run on the local stack: the empty start screen, the sample feed, a
// whole first session and the done screen (docs/guide/getting-started/,
// scheduling.md, "How the rules are checked"). The sample is served by the
// test, as the docs site serves it.

import { NEW_ITEMS_PER_DAY } from "@notablia/scheduler";
import { expect, test } from "@playwright/test";
import { messages } from "../../src/messages/en";
import { expectAccessible } from "../accessible";
import { signIn } from "../client";
import {
  deleteFeeds,
  previewSampleFrom,
  SAMPLE,
  SAMPLE_FEED,
  type ServedFeed,
  serveFeed,
} from "../feeds";
import { learnAll } from "../learn";

let sample: ServedFeed;

test.beforeAll(async () => {
  sample = await serveFeed(SAMPLE_FEED);
});

test.afterAll(async () => {
  await sample.close();
  await deleteFeeds([sample.url]);
});

test("SRC-10, SCH-9, SCH-13, DEV-8: a first run adds the sample feed and learns it", async ({
  page,
}) => {
  // Counts the requests to keep the app's storage (DEV-8).
  await page.addInitScript(() => {
    const persist = navigator.storage.persist.bind(navigator.storage);
    navigator.storage.persist = () => {
      sessionStorage.setItem("persist-asked", "yes");
      return persist();
    };
  });
  await previewSampleFrom(page, sample);
  await page.goto("/");
  expect(await signIn(page, "E2E_FIRST_RUN")).toBeNull();
  await page.reload();

  await expect(page.getByRole("heading", { name: messages.start.empty })).toBeVisible();
  await expectAccessible(page);
  await page.getByRole("button", { name: messages.start.addSample }).click();

  // SRC-6: the preview, loaded on its own screen.
  await expect(page.getByRole("heading", { name: SAMPLE.source.title })).toBeVisible();
  await expect(page.getByText(messages.preview.items(SAMPLE.items.length))).toBeVisible();
  await expectAccessible(page);
  await page.getByRole("button", { name: messages.preview.add, exact: true }).click();

  // The start screen lists it once its items are on the device (SRC-9, DEV-5),
  // with today's new items (SCH-8).
  await expect(page.getByRole("listitem").filter({ hasText: SAMPLE.source.title })).toContainText(
    messages.start.items(SAMPLE.items.length),
  );
  await expect(page.getByText(String(NEW_ITEMS_PER_DAY), { exact: true })).toBeVisible();
  await expectAccessible(page);
  expect(await page.evaluate(() => sessionStorage.getItem("persist-asked"))).toBe("yes");

  await page.getByRole("button", { name: messages.start.learn }).click();
  await expect(page.getByText(messages.session.left(NEW_ITEMS_PER_DAY))).toBeVisible();
  await page.keyboard.press("Space");
  await expectAccessible(page);

  // Good on a new card brings it back once in the same session (SCH-10, SCH-11).
  await page.keyboard.press("3");
  expect(1 + (await learnAll(page))).toBe(2 * NEW_ITEMS_PER_DAY);
  await expect(page.getByText(messages.done.rated(2 * NEW_ITEMS_PER_DAY))).toBeVisible();
  // Three items of the sample are left for the next learning day.
  await expect(page.getByText(messages.done.nextReview({ when: "tomorrow" }))).toBeVisible();
  await expectAccessible(page);

  await page.getByRole("button", { name: messages.done.backToStart }).click();
  await expect(page.getByText(messages.start.nothingNow)).toBeVisible();

  // ACC-11: the ratings aren't saved to the account yet, so signing out warns.
  await page.getByRole("button", { name: messages.nav.account }).click();
  await page.getByRole("button", { name: messages.signedIn.signOut }).click();
  await expect(page.getByRole("alertdialog")).toContainText(
    messages.signOutWarning.body(2 * NEW_ITEMS_PER_DAY),
  );
  await page.getByRole("button", { name: messages.dialog.cancel }).click();
});
