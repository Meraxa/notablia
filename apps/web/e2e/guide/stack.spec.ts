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
import { offerInstall, shoot } from "./shoot";

// The guide's screenshots from the dev server and the local stack: "Create an
// account", "Install the app", "Add your first source", "Your first session",
// "Answer exercises and rate yourself", "The Today screen", "Run a session",
// "Resurfacing quotes", "Reference items", "Settings", "Add a source by URL",
// "Learn offline and on several devices". The test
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

test("first source, sessions and settings", async ({ page }) => {
  await previewSampleFrom(page, sample);
  await page.goto("/");
  expect(await signIn(page, "E2E_FIRST_RUN")).toBeNull();
  await page.reload();
  await expect(page.getByRole("heading", { name: messages.today.empty })).toBeVisible();
  await shoot(page, "today-empty", { area: "screen" });

  await page.getByRole("button", { name: messages.nav.account }).click();
  await expect(page.getByRole("button", { name: messages.signedIn.signOut })).toBeVisible();
  await shoot(page, "account", { area: "screen" });
  await shoot(page, "settings", { folder: "account", area: "screen" });
  await page.getByRole("button", { name: messages.nav.today }).click();

  await page.getByRole("button", { name: messages.today.addSample }).click();
  await expect(page.getByRole("heading", { name: SAMPLE.source.title })).toBeVisible();
  await shoot(page, "preview-sample", { area: "content" });
  await page.getByRole("button", { name: messages.preview.add, exact: true }).click();
  await expect(page.getByRole("button", { name: messages.today.learn })).toBeVisible();
  await shoot(page, "today", { area: "screen" });
  await shoot(page, "today", { folder: "learning", area: "screen" });

  await page.getByRole("button", { name: messages.nav.sources }).click();
  await expect(page.getByText(SAMPLE.source.title)).toBeVisible();
  await shoot(page, "sources", { area: "screen" });

  // "Reference items": Search on a first visit, then a cheat sheet opened.
  await page.getByRole("button", { name: messages.nav.search }).click();
  await expect(page.getByText(messages.search.hint)).toBeVisible();
  await shoot(page, "search", { folder: "content", area: "screen" });
  await page.getByLabel(messages.search.field).fill("ratings glance");
  const cheatSheet = page.getByRole("button", { name: /^The four ratings at a glance/ });
  await cheatSheet.click();
  await expect(page.getByRole("cell", { name: "You forgot" })).toBeVisible();
  await shoot(page, "search-result", { folder: "content", area: "screen" });
  await page.getByRole("button", { name: messages.nav.today }).click();

  await page.getByRole("button", { name: messages.today.learn }).click();
  await expect(page.getByRole("button", { name: messages.session.showAnswer })).toBeVisible();
  await shoot(page, "session", { area: "screen" });
  await page.getByRole("button", { name: messages.session.showAnswer }).click();
  await shoot(page, "answer", { folder: "learning", area: "screen" });
  await page.keyboard.press("3");

  // Each card rated Good twice and each quote answered with Fine. The first
  // quote and the end of the first session are shot on the way.
  const show = page.getByRole("button", { name: messages.session.showAnswer });
  const fine = page.getByRole("button", { name: messages.session.feedback.fine });
  const done = page.getByRole("heading", { level: 1, name: messages.done.title });
  const sessionDone = page.getByRole("heading", { level: 1, name: messages.done.sessionDone });
  let quoteShot = false;
  let sessionDoneShot = false;
  for (let step = 0; step < 200; step++) {
    await expect(show.or(fine).or(done).or(sessionDone)).toBeVisible();
    if (await done.isVisible()) break;
    if (await sessionDone.isVisible()) {
      if (!sessionDoneShot)
        await shoot(page, "session-done", { folder: "learning", area: "screen" });
      sessionDoneShot = true;
      await page.getByRole("button", { name: messages.done.keepGoing }).click();
      continue;
    }
    if (await fine.isVisible()) {
      // Before the shot, which takes the focus ring away.
      await expect(fine).toBeFocused();
      if (!quoteShot) await shoot(page, "quote", { folder: "content", area: "screen" });
      quoteShot = true;
      const quote = (await page.locator("blockquote").textContent()) ?? "";
      await page.keyboard.press("2");
      await expect(page.locator("blockquote").filter({ hasText: quote })).toHaveCount(0);
      continue;
    }
    await expect(show).toBeFocused();
    await page.keyboard.press("Space");
    await expect(page.getByRole("button", { name: /^Good/ })).toBeFocused();
    await page.keyboard.press("3");
  }
  expect(quoteShot && sessionDoneShot).toBe(true);
  await shoot(page, "done", { area: "screen" });
  await shoot(page, "done", { folder: "learning", area: "screen" });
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

test("a new device and the status line", async ({ context, page }) => {
  // The first start waits for the account's history (SYNC-9): it is held back
  // here until the shot is taken.
  let release = () => {};
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  await context.route(
    (url) => url.pathname.endsWith("/learning_events"),
    async (route) => {
      await held;
      await route.continue();
    },
  );
  await previewSampleFrom(page, sample);
  await page.goto("/");
  expect(await signIn(page, "E2E_SYNC")).toBeNull();
  await page.reload();
  await expect(page.getByText(messages.firstLoad.loading)).toBeVisible();
  await shoot(page, "first-load", { folder: "learning", area: "screen" });
  release();
  await page.getByRole("button", { name: messages.today.addSample }).click();
  await page.getByRole("button", { name: messages.preview.add, exact: true }).click();
  await expect(page.getByRole("button", { name: messages.today.learn })).toBeVisible({
    timeout: 15_000,
  });

  // Three answers that haven't reached the account: their upload is held
  // back, and then the device goes offline (SYNC-11).
  await context.route(
    (url) => url.pathname.endsWith("/save_learning_events"),
    () => new Promise(() => {}),
  );
  await page.getByRole("button", { name: messages.today.learn }).click();
  const show = page.getByRole("button", { name: messages.session.showAnswer });
  const fine = page.getByRole("button", { name: messages.session.feedback.fine });
  for (let answered = 0; answered < 3; answered++) {
    await expect(show.or(fine)).toBeVisible();
    if (await fine.isVisible()) {
      const quote = (await page.locator("blockquote").textContent()) ?? "";
      await page.keyboard.press("2");
      await expect(page.locator("blockquote").filter({ hasText: quote })).toHaveCount(0);
      continue;
    }
    await page.keyboard.press("Space");
    await expect(page.getByRole("button", { name: /^Good/ })).toBeFocused();
    await page.keyboard.press("3");
  }
  await expect(show.or(fine)).toBeVisible();
  await page.getByRole("button", { name: messages.session.endSession }).click();
  await page.getByRole("button", { name: messages.nav.account }).click();
  await context.setOffline(true);
  await expect(page.getByText(messages.sync.offline(3))).toBeVisible();
  await shoot(page, "account-sync", { folder: "learning", area: "screen" });
});
