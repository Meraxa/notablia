import { expect, type Page } from "@playwright/test";
import { messages } from "../src/messages/en";
import { ratingButton } from "./home";

/** What `learnAll` went through. */
export interface Learned {
  /** Cards rated, a card that came back counted each time. */
  cards: number;
  /** Quotes answered. */
  quotes: number;
  /** Sessions: one, and one more for each Keep going. */
  sessions: number;
  /** The terms of the cards rated, in order, a card that came back each time. */
  terms: string[];
}

/**
 * Learns until the day is done: turns each card over with the space bar, or
 * types another name where a concept is asked for by its explanation (EX-8),
 * and rates it with `key` (SCH-1), answers each quote with Fine (the key 2,
 * RES-6), and selects Keep going when a session reaches its size (SCH-18).
 */
export async function learnAll(page: Page, key: "1" | "2" | "3" | "4" = "3"): Promise<Learned> {
  const m = messages.session;
  const show = page.getByRole("button", { name: m.showAnswer });
  const name = page.getByRole("textbox", { name: messages.note.whatIsItCalled });
  const fine = page.getByRole("button", { name: m.feedback.fine });
  const done = page.getByRole("heading", { level: 1, name: messages.done.title });
  const sessionDone = page.getByRole("heading", { level: 1, name: messages.done.sessionDone });
  const learned: Learned = { cards: 0, quotes: 0, sessions: 1, terms: [] };
  for (let step = 0; step <= 200; step++) {
    await expect(show.or(name).or(fine).or(done).or(sessionDone)).toBeVisible();
    if (await done.isVisible()) return learned;
    if (await sessionDone.isVisible()) {
      await page.getByRole("button", { name: messages.done.keepGoing }).click();
      learned.sessions++;
      continue;
    }
    if (await fine.isVisible()) {
      await expect(fine, "each quote starts at Fine").toBeFocused();
      const quote = (await page.locator("blockquote").textContent()) ?? "";
      await page.keyboard.press("2");
      // The next one may be a quote too: wait until this one is gone.
      await expect(page.locator("blockquote").filter({ hasText: quote })).toHaveCount(0);
      learned.quotes++;
      continue;
    }
    if (await name.isVisible()) {
      await expect(name, "a concept to name starts in the field").toBeFocused();
      await page.keyboard.type("Another name");
      await page.keyboard.press("Enter");
    } else {
      await expect(show, "each other card starts at Show answer").toBeFocused();
      await page.keyboard.press("Space");
    }
    await expect(ratingButton(page, 3)).toBeFocused();
    learned.terms.push((await page.getByRole("heading", { level: 1 }).textContent()) ?? "");
    await page.keyboard.press(key);
    learned.cards++;
  }
  throw new Error("the day doesn't end");
}
