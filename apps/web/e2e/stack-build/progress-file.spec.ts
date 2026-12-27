// The way back from a progress file (docs/architecture/progress-file.md,
// "Storing a file again"): its events, made offline, are stored in another
// account that has the same source, and the same cards are due there.
import { readFile } from "node:fs/promises";
import { createClient } from "@aws-amplifygen3/backend-client-js";
import { expect, type Page, test } from "@playwright/test";
import type { Progress } from "../../src/lib/progress";
import { messages } from "../../src/messages/en";
import { testUser } from "../client";
import {
  deleteFeeds,
  openCommonFeed,
  previewAs,
  SCIENCE,
  type ServedFeed,
  serveFeed,
} from "../feeds";
import { closePanel, openAccountPanel, startLearning } from "../home";
import { cardsOnDevice, device, eventsOnDevice, learnSome, readyOffline, today } from "./device";
import { signInBuild } from "./sign-in";

let science: ServedFeed;

test.beforeAll(async () => {
  science = await serveFeed(SCIENCE.body);
});

test.afterAll(async () => {
  await science.close();
  await deleteFeeds([science.url]);
});

/** Adds the common feed and waits until its items are on the device (SRC-9, DEV-5). */
async function addScience(page: Page) {
  await openCommonFeed(page, SCIENCE);
  await page.getByRole("button", { name: messages.preview.add, exact: true }).click();
  await expect(startLearning(page)).toBeVisible({
    timeout: 15_000,
  });
}

test("PROG-2, PROG-4: a file made offline brings the progress back in another account", async ({
  browser,
  context,
  page,
}) => {
  await previewAs(context, SCIENCE.url, science);
  await signInBuild(context, page, "E2E_PROGRESS");
  await addScience(page);
  await readyOffline(page);
  await context.setOffline(true);
  await learnSome(page, 4, "3");

  await openAccountPanel(page, "settings");
  const downloading = page.waitForEvent("download");
  await page.getByRole("button", { name: messages.progress.download }).click();
  const download = await downloading;
  expect(download.suggestedFilename()).toMatch(/^notablia-progress-\d{4}-\d\d-\d\d\.json$/);
  const text = await readFile(await download.path(), "utf8");
  // PROG-5
  expect(text).not.toContain(testUser("E2E_PROGRESS").email);
  const { events, sources } = JSON.parse(text) as Progress;
  expect(events).toHaveLength(4);
  expect(sources.map((source) => source.title)).toEqual([SCIENCE.title]);

  // Another account gets the source first, then the events; twice does no harm.
  const other = await device(browser);
  const otherPage = await other.newPage();
  await previewAs(other, SCIENCE.url, science);
  await signInBuild(other, otherPage, "E2E_PROGRESS_OTHER");
  await addScience(otherPage);
  const account = createClient("http://localhost:3001", "hpk_v1.local", {
    auth: { authMode: "token" },
  });
  const signedIn = await account.auth.signIn.email(testUser("E2E_PROGRESS_OTHER"));
  if (signedIn.error) throw new Error(signedIn.error.message);
  for (let time = 0; time < 2; time++) {
    const { error } = await account.rpc("save_learning_events", { p_events: events });
    expect(error).toBeNull();
  }
  await otherPage.reload();
  await expect.poll(() => eventsOnDevice(otherPage), { timeout: 15_000 }).toBe(4);
  expect(await cardsOnDevice(otherPage)).toEqual(await cardsOnDevice(page));
  await closePanel(page);
  expect(await today(otherPage)).toBe(await today(page));
  await other.close();
});
