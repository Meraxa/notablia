// Searching offline in a production build (docs/architecture/search.md, "How
// the rules are checked"): the sample feed's reference items are found,
// opened and remembered on the device, without the backend.
import { expect, test } from "@playwright/test";
import { messages } from "../../src/messages/en";
import {
  deleteFeeds,
  openCommonFeed,
  previewAs,
  SAMPLE,
  type ServedFeed,
  serveFeed,
} from "../feeds";
import { searchField, searchResult } from "../home";
import { signInBuild } from "./sign-in";

const CHEAT_SHEET = "The four ratings at a glance";
let sample: ServedFeed;

test.beforeAll(async () => {
  sample = await serveFeed(SAMPLE.body);
});

test.afterAll(async () => {
  await sample.close();
  await deleteFeeds([sample.url]);
});

test("SEARCH-8, SEARCH-11, SEARCH-12, DEV-1: a reference item is found offline and is recently opened after a restart", async ({
  context,
  page,
}) => {
  await previewAs(context, SAMPLE.url, sample);
  await signInBuild(context, page, "E2E_SEARCH");
  await openCommonFeed(page, SAMPLE);
  await page.getByRole("button", { name: messages.preview.add, exact: true }).click();
  // Back on Today once its items are on the device: the course card (CRS-14).
  await expect(
    page.getByText(messages.home.nextLesson(1, SAMPLE.policies.study ?? 0)),
  ).toBeVisible();
  await page.evaluate(() => navigator.serviceWorker.ready);
  await context.setOffline(true);

  // A first visit: the hint and the reference items (SEARCH-8).
  await searchField(page).click();
  await expect(page.getByText(messages.search.hint)).toBeVisible();
  await expect(searchResult(page, CHEAT_SHEET)).toBeVisible();

  // Every word a prefix (SEARCH-2); the cheat sheet opens in place with its table (SEARCH-11).
  await searchField(page).fill("ratings glan");
  await expect(page.getByText(messages.search.count(1))).toBeVisible();
  await searchResult(page, CHEAT_SHEET).click();
  await expect(searchResult(page, CHEAT_SHEET)).toBeChecked();
  await expect(page.getByRole("cell", { name: "You forgot" })).toBeVisible();
  await expect(page.getByText(messages.search.status.reference)).toBeVisible();

  // It is under Recently opened (SEARCH-12), also once started again, still offline (DEV-1).
  await searchField(page).fill("");
  await expect(page.getByRole("heading", { name: messages.search.recent })).toBeVisible();
  await page.reload();
  await searchField(page).click();
  await expect(page.getByRole("heading", { name: messages.search.recent })).toBeVisible();
  await expect(searchResult(page, CHEAT_SHEET)).toBeVisible();
  // The only result: the history holds just the one item opened.
  await expect(
    page.getByRole("radiogroup", { name: messages.search.choose }).getByRole("radio"),
  ).toHaveCount(1);
});
