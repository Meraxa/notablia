import path from "node:path";
import { type Locator, type Page, test } from "@playwright/test";

import { accountPopover } from "../home";

type ShootOptions = {
  /** The guide folder whose images/ get the file. */
  folder?: "getting-started" | "sources" | "learning" | "content" | "account" | "authors";
  /** Keep the laptop window, or capture the panel (otherwise the given section). */
  area: "screen" | "card";
  section?: Locator;
};

/** Saves what the page shows as a guide image, without resizing the window. */
export async function shoot(
  page: Page,
  name: string,
  { folder = "getting-started", area, section }: ShootOptions,
) {
  await page.evaluate(() => document.fonts.ready);
  // A focus ring from the test's keyboard and a hover from its last click
  // aren't part of what the guide shows.
  if (!(await accountPopover(page).isVisible())) {
    await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  }
  await page.mouse.move(0, 0);
  const web = path.dirname(test.info().config.configFile ?? "");
  const file = path.join(web, "../../docs/guide", folder, "images", `${name}.png`);
  if (area === "screen") {
    await page.screenshot({ path: file, animations: "disabled" });
    return;
  }
  const dialog = page.getByRole("dialog");
  const card = (await dialog.isVisible()) ? dialog : section;
  if (!card) throw new Error(`No panel or section for ${name}`);
  await card.screenshot({ path: file, animations: "disabled" });
}

/** The browser's install offer, as Chrome sends it (APP-2). */
export function offerInstall(page: Page) {
  return page.evaluate(() => {
    const offer = Object.assign(new Event("beforeinstallprompt", { cancelable: true }), {
      prompt: async () => {},
      userChoice: Promise.resolve({ outcome: "dismissed" }),
    });
    window.dispatchEvent(offer);
  });
}
