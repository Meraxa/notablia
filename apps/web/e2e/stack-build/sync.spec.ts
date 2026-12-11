// Two devices of one account in a production build (docs/architecture/sync.md,
// "How the rules are checked"): each learns offline, both come back online and
// end up with the same cards and the same Today screen; a third signs in
// afresh, waits for the history, and shows the same (SYNC-1 to SYNC-9).
import type { Browser, BrowserContext, Page } from "@playwright/test";
import { expect, test } from "@playwright/test";
import { messages } from "../../src/messages/en";
import { deleteFeeds, previewSampleFrom, SAMPLE_FEED, type ServedFeed, serveFeed } from "../feeds";
import { signInBuild } from "./sign-in";

const USER = "E2E_SYNC";
let sample: ServedFeed;

test.beforeAll(async () => {
  sample = await serveFeed(SAMPLE_FEED);
});

test.afterAll(async () => {
  await sample.close();
  await deleteFeeds([sample.url]);
});

/** A second browser profile: another device of the same account. */
function device(browser: Browser): Promise<BrowserContext> {
  return browser.newContext(test.info().project.use);
}

/** Reads a store of the build's local database. */
function readStore(page: Page, store: "cards" | "reviews" | "resurfaceEvents") {
  return page.evaluate(
    (name) =>
      new Promise<unknown[]>((resolve, reject) => {
        const open = indexedDB.open("notablia");
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const all = open.result.transaction(name).objectStore(name).getAll();
          all.onsuccess = () => {
            resolve(all.result);
            open.result.close();
          };
          all.onerror = () => reject(all.error);
        };
      }),
    store,
  );
}

/** Ratings and feedback on the device. */
async function eventsOnDevice(page: Page): Promise<number> {
  return (
    (await readStore(page, "reviews")).length + (await readStore(page, "resurfaceEvents")).length
  );
}

/** The device's cards, in the order of their IDs, without the marks that only the device keeps. */
async function cardsOnDevice(page: Page) {
  const cards = (await readStore(page, "cards")) as { cardId: string }[];
  return cards.sort((a, b) => a.cardId.localeCompare(b.cardId));
}

/** Lets the service worker take over the page, so the whole app works offline (APP-4). */
async function readyOffline(page: Page) {
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload();
  await expect(page.getByRole("button", { name: messages.today.learn })).toBeVisible();
  expect(await page.evaluate(() => navigator.serviceWorker.controller !== null)).toBe(true);
}

/** What Today shows: the counts to review, new and quotes. */
async function today(page: Page): Promise<string> {
  await page.getByRole("button", { name: messages.nav.today }).click();
  await expect(page.getByRole("button", { name: messages.today.learn })).toBeVisible();
  return (await page.getByRole("main").locator("section").first().textContent()) ?? "";
}

/**
 * Answers `steps` cards and quotes, rating cards with `key`, then ends the
 * session (SCH-14) and goes back to Today.
 */
async function learnSome(page: Page, steps: number, key: "1" | "2" | "3" | "4") {
  const m = messages.session;
  await page.getByRole("button", { name: messages.today.learn }).click();
  const show = page.getByRole("button", { name: m.showAnswer });
  const fine = page.getByRole("button", { name: m.feedback.fine });
  for (let step = 0; step < steps; step++) {
    await expect(show.or(fine)).toBeVisible();
    if (await fine.isVisible()) {
      const quote = (await page.locator("blockquote").textContent()) ?? "";
      await page.keyboard.press("2");
      await expect(page.locator("blockquote").filter({ hasText: quote })).toHaveCount(0);
      continue;
    }
    await page.keyboard.press("Space");
    await expect(page.getByRole("button", { name: /^Good/ })).toBeFocused();
    await page.keyboard.press(key);
  }
  // The last answer is kept once the next card or quote shows.
  await expect(show.or(fine)).toBeVisible();
  await page.getByRole("button", { name: m.endSession }).click();
  await expect(page.getByRole("button", { name: messages.today.learn })).toBeVisible();
}

test("SYNC-1 to SYNC-9: two devices learn offline and end up the same, and a new one loads it all", async ({
  browser,
  context: desk,
  page: deskPage,
}) => {
  // The desk adds the sample feed; the phone signs in and loads it (SYNC-9).
  await previewSampleFrom(desk, sample);
  await signInBuild(desk, deskPage, USER);
  await deskPage.getByRole("button", { name: messages.today.addSample }).click();
  await deskPage.getByRole("button", { name: messages.preview.add, exact: true }).click();
  // Back on Today once its items are on the device (SRC-9, DEV-5).
  await expect(deskPage.getByRole("button", { name: messages.today.learn })).toBeVisible({
    timeout: 15_000,
  });
  const fresh = await today(deskPage);
  await readyOffline(deskPage);

  const phone = await device(browser);
  const phonePage = await phone.newPage();
  await signInBuild(phone, phonePage, USER);
  await expect(phonePage.getByRole("button", { name: messages.today.learn })).toBeVisible({
    timeout: 15_000,
  });
  expect(await today(phonePage)).toBe(fresh);
  await readyOffline(phonePage);

  // Both learn offline, partly the same new cards, with different ratings.
  await desk.setOffline(true);
  await phone.setOffline(true);
  await learnSome(deskPage, 3, "3");
  await learnSome(phonePage, 5, "2");
  expect(await eventsOnDevice(deskPage)).toBe(3);
  expect(await eventsOnDevice(phonePage)).toBe(5);

  // Back online, each uploads its own (SYNC-1, SYNC-11).
  await desk.setOffline(false);
  await phone.setOffline(false);
  for (const page of [deskPage, phonePage]) {
    await page.getByRole("button", { name: messages.nav.account }).click();
    await expect(page.getByText(messages.sync.saved)).toBeVisible({ timeout: 15_000 });
  }

  // At the next start, each fetches the other's and rebuilds its cards from
  // both (SYNC-5, SYNC-6, SYNC-8): the same cards, counts and quotes done.
  for (const page of [deskPage, phonePage]) {
    await page.reload();
    await expect.poll(() => eventsOnDevice(page), { timeout: 15_000 }).toBe(8);
  }
  expect(await cardsOnDevice(phonePage)).toEqual(await cardsOnDevice(deskPage));
  const merged = await today(deskPage);
  expect(merged).not.toBe(fresh);
  expect(await today(phonePage)).toBe(merged);

  // A third device waits for the history before it shows Today (SYNC-9).
  const laptop = await device(browser);
  const laptopPage = await laptop.newPage();
  let release = () => {};
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  await laptop.route(
    (url) => url.pathname.endsWith("/learning_events"),
    async (route) => {
      await held;
      await route.continue();
    },
  );
  await signInBuild(laptop, laptopPage, USER);
  await expect(laptopPage.getByText(messages.firstLoad.loading)).toBeVisible();
  await expect(laptopPage.getByRole("navigation")).toHaveCount(0);
  release();
  await expect(laptopPage.getByRole("button", { name: messages.today.learn })).toBeVisible({
    timeout: 15_000,
  });
  expect(await today(laptopPage)).toBe(merged);
  expect(await cardsOnDevice(laptopPage)).toEqual(await cardsOnDevice(deskPage));

  await Promise.all([phone.close(), laptop.close()]);
});
