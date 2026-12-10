import { revision } from "@notablia/feed";
import { expect, test } from "@playwright/test";
import { messages } from "../../src/messages/en";
import { signIn } from "../client";
import {
  deleteFeeds,
  previewAs,
  previewSampleFrom,
  SAMPLE,
  SAMPLE_FEED,
  type ServedFeed,
  serveFeed,
} from "../feeds";
import { learnAll } from "../learn";
import { offerInstall, shoot } from "./shoot";

// The guide's screenshots from the dev server and the local stack: "Create an
// account", "Install the app", "Add your first source", "Your first session",
// "Answer exercises and rate yourself" and "Add a source by URL". The test
// users sign in through the backend client (ACC-14); the feeds are served here.

const EXAMPLE_URL = "https://example.com/learn.json";
let sample: ServedFeed;
let example: ServedFeed;

test.beforeAll(async () => {
  sample = await serveFeed(SAMPLE_FEED);
  const items = [];
  for (const [position, term] of [
    "Threat model",
    "Least privilege",
    "Defense in depth",
  ].entries()) {
    const item = {
      kind: "concept" as const,
      id: `item-${position}`,
      policy: "memorize",
      term,
      body: `What **${term}** means.`,
    };
    items.push({ ...item, revision: await revision(item) });
  }
  example = await serveFeed(
    JSON.stringify({
      format: 1,
      source: {
        title: "Notes on security",
        language: "en",
        author: "Sam Example",
        homepage: "https://example.com/",
      },
      items,
    }),
  );
});

test.afterAll(async () => {
  await Promise.all([sample.close(), example.close()]);
  await deleteFeeds([sample.url, example.url]);
});

test("sign-in screen", async ({ page }) => {
  await page.goto("/");
  await expect(
    page.getByRole("button", { name: messages.signIn.continueWithGoogle }),
  ).toBeVisible();
  await shoot(page, "sign-in");

  await offerInstall(page);
  await expect(page.getByRole("button", { name: messages.account.install })).toBeVisible();
  await shoot(page, "install");
});

test("first source and session", async ({ page }) => {
  await previewSampleFrom(page, sample);
  await page.goto("/");
  expect(await signIn(page, "E2E_FIRST_RUN")).toBeNull();
  await page.reload();
  await expect(page.getByRole("heading", { name: messages.today.empty })).toBeVisible();
  await shoot(page, "start-empty", { area: "content" });

  await page.getByRole("button", { name: messages.nav.account }).click();
  await expect(page.getByRole("button", { name: messages.signedIn.signOut })).toBeVisible();
  await shoot(page, "account", { area: "content" });
  await page.getByRole("button", { name: messages.nav.today }).click();

  await page.getByRole("button", { name: messages.today.addSample }).click();
  await expect(page.getByRole("heading", { name: SAMPLE.source.title })).toBeVisible();
  await shoot(page, "preview-sample", { area: "content" });
  await page.getByRole("button", { name: messages.preview.add, exact: true }).click();
  await expect(page.getByRole("button", { name: messages.today.learn })).toBeVisible();
  await shoot(page, "start", { area: "content" });

  await page.getByRole("button", { name: messages.today.learn }).click();
  await expect(page.getByRole("button", { name: messages.session.showAnswer })).toBeVisible();
  await shoot(page, "session", { area: "screen" });
  await page.getByRole("button", { name: messages.session.showAnswer }).click();
  await shoot(page, "answer", { folder: "learning", area: "screen" });

  // Each card rated Good twice, until the done screen.
  await page.keyboard.press("3");
  await learnAll(page);
  await shoot(page, "done", { area: "screen" });
});

test("a source added by URL", async ({ page }) => {
  await previewAs(page, EXAMPLE_URL, example);
  await page.goto("/");
  expect(await signIn(page, "E2E_DOWNLOAD")).toBeNull();
  await page.reload();
  await page.getByRole("button", { name: messages.today.addByUrl }).click();
  await page.getByLabel(messages.addSource.feedAddress).fill(EXAMPLE_URL);
  await shoot(page, "add-source", { folder: "sources", area: "content" });

  await page.getByRole("button", { name: messages.addSource.check }).click();
  await expect(page.getByRole("heading", { name: "Notes on security" })).toBeVisible();
  await shoot(page, "preview", { folder: "sources", area: "content" });
});
