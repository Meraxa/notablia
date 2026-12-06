import { expect, type Page } from "@playwright/test";
import { messages } from "../src/messages/en";

/**
 * Learns until the done screen: turns each card over with the space bar and
 * rates it with `key` (SCH-1). Resolves to how many cards were rated.
 */
export async function learnAll(page: Page, key: "1" | "2" | "3" | "4" = "3"): Promise<number> {
  const show = page.getByRole("button", { name: messages.session.showAnswer });
  const done = page.getByRole("heading", { level: 1, name: messages.done.title });
  for (let rated = 0; rated <= 100; rated++) {
    await expect(show.or(done)).toBeVisible();
    if (await done.isVisible()) return rated;
    await expect(show, "each card starts at Show answer").toBeFocused();
    await page.keyboard.press("Space");
    await expect(page.getByRole("button", { name: /^Good/ })).toBeFocused();
    await page.keyboard.press(key);
  }
  throw new Error("the session doesn't end");
}
