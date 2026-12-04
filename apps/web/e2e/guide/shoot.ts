import path from "node:path";
import { type Page, test } from "@playwright/test";

/** Saves the account card, with a margin of the page around it, as a guide image. */
export async function shoot(page: Page, name: string) {
  await page.evaluate(() => document.fonts.ready);
  const card = page.locator("main section").first();
  const box = await card.boundingBox();
  if (!box) throw new Error("No card on the page");
  const margin = 16;
  const web = path.dirname(test.info().config.configFile ?? "");
  await page.screenshot({
    path: path.join(web, "../../docs/guide/getting-started/images", `${name}.png`),
    animations: "disabled",
    clip: {
      x: Math.max(0, box.x - margin),
      y: Math.max(0, box.y - margin),
      width: box.width + 2 * margin,
      height: box.height + 2 * margin,
    },
  });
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
