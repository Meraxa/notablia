// A download that arrives during a session leaves the session as it started
// (DEV-7): a second source reaches the device while a session of the first
// runs, in a production build against the local stack.
import { randomUUID } from "node:crypto";
import { createClient } from "@aws-amplifygen3/backend-client-js";
import { NEW_ITEMS_PER_DAY } from "@notablia/scheduler";
import { expect, test } from "@playwright/test";
import { messages } from "../../src/messages/en";
import { testUser } from "../client";
import {
  conceptFeed,
  deleteFeeds,
  SAMPLE,
  SAMPLE_FEED,
  type ServedFeed,
  serveFeed,
} from "../feeds";
import { learnAll } from "../learn";
import { signInBuild, sourcesOnDevice } from "./sign-in";

const run = randomUUID();
const title = `During a session ${run}`;
let first: ServedFeed;
let sample: ServedFeed;

test.beforeAll(async () => {
  first = await serveFeed(await conceptFeed(title, ["Alpha", "Beta"]));
  sample = await serveFeed(SAMPLE_FEED);
});

test.afterAll(async () => {
  await Promise.all([first.close(), sample.close()]);
  await deleteFeeds([first.url, sample.url]);
});

/** Subscribes the user to a feed outside the app, as another device would. */
async function subscribeElsewhere(url: string) {
  const { email, password } = testUser("E2E_DOWNLOAD");
  const client = createClient("http://localhost:3001", "hpk_v1.local", {
    auth: { authMode: "token" },
  });
  const { error } = await client.auth.signIn.email({ email, password });
  if (error) throw new Error(error.message);
  const { data: token } = await client.auth.token();
  const response = await fetch("http://localhost:3002/preview", {
    method: "POST",
    headers: { authorization: `Bearer ${token?.token}`, "content-type": "application/json" },
    body: JSON.stringify({ url }),
  });
  const preview = (await response.json()) as { feedId: string; versionId: string };
  const insert = await client
    .from("subscriptions")
    .insert({ feed_id: preview.feedId, accepted_version_id: preview.versionId });
  if (insert.error) throw new Error(insert.error.message);
}

test("DEV-7: a source that arrives during a session doesn't change it", async ({
  context,
  page,
}) => {
  await signInBuild(context, page, "E2E_DOWNLOAD");
  await page.getByRole("button", { name: messages.today.addSource }).click();
  await page.getByLabel(messages.addSource.feedAddress).fill(first.url);
  await page.getByRole("button", { name: messages.addSource.check }).click();
  await page.getByRole("button", { name: messages.preview.add, exact: true }).click();
  await page.getByRole("button", { name: messages.today.learn }).click();
  await expect(page.getByText(messages.session.left(2))).toBeVisible();
  await page.keyboard.press("Space");
  await page.keyboard.press("3");

  // The sample arrives: back online, the app checks the session and downloads (DEV-5).
  await subscribeElsewhere(sample.url);
  await context.setOffline(true);
  await context.setOffline(false);
  await expect.poll(() => sourcesOnDevice(page)).toBe(2);

  // The session goes on with its own two cards, each rated Good twice.
  expect(1 + (await learnAll(page)).cards).toBe(4);
  await expect(page.getByText(messages.done.wentThrough(4))).toBeVisible();

  // The next session has the sample's items, within the day's limit (SCH-7).
  await page.getByRole("button", { name: messages.done.backToToday }).click();
  await expect(page.getByText(String(NEW_ITEMS_PER_DAY - 2), { exact: true })).toBeVisible();
  await page.getByRole("button", { name: messages.nav.sources }).click();
  await expect(page.getByText(SAMPLE.source.title)).toBeVisible();
});
