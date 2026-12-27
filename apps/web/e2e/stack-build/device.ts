import type { Browser, BrowserContext, Page } from "@playwright/test";
import { expect, test } from "@playwright/test";
import { messages } from "../../src/messages/en";

// A production build as a device of an account: what its local database holds,
// and learning on it.

/** A second browser profile: another device of the same account. */
export function device(browser: Browser): Promise<BrowserContext> {
  return browser.newContext(test.info().project.use);
}

/** Reads a store of the build's local database. */
export function readStore(page: Page, store: "cards" | "reviews" | "resurfaceEvents") {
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
export async function eventsOnDevice(page: Page): Promise<number> {
  return (
    (await readStore(page, "reviews")).length + (await readStore(page, "resurfaceEvents")).length
  );
}

/** The device's cards, in the order of their IDs, without the marks that only the device keeps. */
export async function cardsOnDevice(page: Page) {
  const cards = (await readStore(page, "cards")) as { cardId: string }[];
  return cards.sort((a, b) => a.cardId.localeCompare(b.cardId));
}

/** Lets the service worker take over the page, so the whole app works offline (APP-4). */
export async function readyOffline(page: Page) {
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload();
  await expect(page.getByRole("button", { name: messages.today.learn })).toBeVisible();
  expect(await page.evaluate(() => navigator.serviceWorker.controller !== null)).toBe(true);
}

/** What Today shows: the counts to review, new and quotes. */
export async function today(page: Page): Promise<string> {
  await page.getByRole("button", { name: messages.nav.today }).click();
  await expect(page.getByRole("button", { name: messages.today.learn })).toBeVisible();
  return (await page.getByRole("main").locator("section").first().textContent()) ?? "";
}

/**
 * Answers `steps` cards and quotes, rating cards with `key`, then ends the
 * session (SCH-14) and goes back to Today.
 */
export async function learnSome(page: Page, steps: number, key: "1" | "2" | "3" | "4") {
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
