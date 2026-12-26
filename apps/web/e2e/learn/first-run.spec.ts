// A first run on the local stack: the empty Today screen, a common feed from
// the catalog, a whole first day of learning with its quote and Keep going,
// and the done screen (scheduling.md, "How the rules are checked"). The feed
// is Learning science basics, which has no lessons, so its items are new from
// the start (CRS-4). It is served by the test, as the docs site serves it.

import { NEW_ITEMS_PER_DAY, QUOTES_PER_DAY } from "@notablia/scheduler";
import { expect, test } from "@playwright/test";
import { messages } from "../../src/messages/en";
import { expectAccessible } from "../accessible";
import { accountEventCount, signIn } from "../client";
import {
  deleteFeeds,
  openCommonFeed,
  previewAs,
  SCIENCE,
  type ServedFeed,
  serveFeed,
} from "../feeds";
import { learnAll } from "../learn";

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

test("SRC-10, SCH-9, SCH-13, SCH-18, RES-6, DEV-8: a first run adds a common feed and learns it", async ({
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
  await previewAs(page, SCIENCE.url, science);
  await page.goto("/");
  expect(await signIn(page, "E2E_FIRST_RUN")).toBeNull();
  await page.reload();

  await expect(page.getByRole("heading", { name: messages.today.empty })).toBeVisible();
  await expectAccessible(page);
  await openCommonFeed(page, SCIENCE);

  // SRC-6: the preview, loaded on its own screen.
  await expect(page.getByRole("heading", { name: SCIENCE.title })).toBeVisible();
  await expect(
    page.getByText(messages.preview.items(SCIENCE.items.length, SCIENCE.policies)),
  ).toBeVisible();
  await expectAccessible(page);
  await page.getByRole("button", { name: messages.preview.add, exact: true }).click();

  // Back on Today once its items are on the device (SRC-9, DEV-5), with
  // today's new items and quotes (SCH-8).
  await expect(page.getByRole("button", { name: messages.today.learn })).toBeVisible();
  await expect(page.getByText(String(NEW_ITEMS_PER_DAY), { exact: true })).toBeVisible();
  await expect(page.getByText(messages.today.quotes(QUOTES))).toBeVisible();
  await expectAccessible(page);
  expect(await page.evaluate(() => sessionStorage.getItem("persist-asked"))).toBe("yes");

  // The Sources tab lists it with its items.
  await page.getByRole("button", { name: messages.nav.sources }).click();
  await expect(page.getByRole("listitem").filter({ hasText: SCIENCE.title })).toContainText(
    messages.sources.items(SCIENCE.items.length),
  );
  await expectAccessible(page);

  // CF-4: the catalog on Add a source marks it "Added".
  await page.getByRole("button", { name: messages.sources.addSource }).click();
  await expect(page.getByRole("button", { name: new RegExp(`^${SCIENCE.title}`) })).toContainText(
    messages.addSource.added,
  );
  await expectAccessible(page);
  await page.getByRole("button", { name: messages.nav.today }).click();

  await page.getByRole("button", { name: messages.today.learn }).click();
  // Today's new items and quotes, fewer than the session's size (SCH-12).
  await expect(page.getByText(messages.session.left(NEW_ITEMS_PER_DAY + QUOTES))).toBeVisible();
  await page.keyboard.press("Space");
  await expectAccessible(page);

  // Good on a new card brings it back once in the same session (SCH-10,
  // SCH-11). With the quote, the day needs more than one session of 20:
  // Keep going starts the next (SCH-13, SCH-18).
  await page.keyboard.press("3");
  const learned = await learnAll(page);
  expect(1 + learned.cards).toBe(2 * NEW_ITEMS_PER_DAY);
  expect(learned.quotes).toBe(QUOTES);
  expect(learned.sessions).toBe(2);
  // The feed's other new items are left for the next learning day.
  await expect(page.getByText(messages.done.nextReview({ when: "tomorrow" }))).toBeVisible();
  await expectAccessible(page);

  await page.getByRole("button", { name: messages.done.backToToday }).click();
  await expect(page.getByText(messages.today.nothingNow)).toBeVisible();

  // SYNC-1, SYNC-8: the ratings and the feedback reach the account, once
  // each, so signing out asks nothing (ACC-11).
  const answers = 2 * NEW_ITEMS_PER_DAY + QUOTES;
  await expect.poll(() => accountEventCount(page), { timeout: 15_000 }).toBe(answers);
  await page.getByRole("button", { name: messages.nav.account }).click();
  await page.getByRole("button", { name: messages.signedIn.signOut }).click();
  await expect(
    page.getByRole("button", { name: messages.signIn.continueWithGoogle }),
  ).toBeVisible();
  await expect(page.getByRole("alertdialog")).toHaveCount(0);
});
