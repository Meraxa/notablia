import path from "node:path";
import { type Page, test } from "@playwright/test";

type ShootOptions = {
  /** The guide folder whose images/ get the file. */
  folder?: "getting-started" | "sources" | "learning" | "content" | "account" | "authors";
  /**
   * What the image shows: `card` the account card, `content` a signed-in
   * screen down to its last element, without the tab bar, `screen` the whole
   * phone screen, such as a destination with its tab bar or a session.
   */
  area?: "card" | "content" | "screen";
};

/** Room for the tab bar below a content shot, in CSS pixels. */
const tabBar = 96;

/** Saves what the page shows, with a margin of the page around it, as a guide image. */
export async function shoot(
  page: Page,
  name: string,
  { folder = "getting-started", area = "card" }: ShootOptions = {},
) {
  await page.evaluate(() => document.fonts.ready);
  // A focus ring from the test's keyboard and a hover from its last click
  // aren't part of what the guide shows.
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  await page.mouse.move(0, 0);
  const web = path.dirname(test.info().config.configFile ?? "");
  const file = path.join(web, "../../docs/guide", folder, "images", `${name}.png`);
  if (area === "screen") {
    await page.screenshot({ path: file, animations: "disabled" });
    return;
  }
  const margin = 16;
  const measure = () =>
    area === "card"
      ? page.locator("main section").first().boundingBox()
      : page.evaluate(() => {
          // The screen's frame fills the height; its content ends earlier.
          // Beside the tab bar, the screen sits in the navigation's frame.
          const frame =
            document.querySelector("main nav")?.nextElementSibling?.firstElementChild ??
            document.querySelector("main > div");
          const parts = [...(frame?.children ?? [])];
          const boxes = parts.map((part) => part.getBoundingClientRect());
          const top = Math.min(...boxes.map((b) => b.top));
          const bottom = Math.max(...boxes.map((b) => b.bottom));
          const left = Math.min(...boxes.map((b) => b.left));
          const right = Math.max(...boxes.map((b) => b.right));
          return { x: left, y: top, width: right - left, height: bottom - top };
        });
  let box = await measure();
  // Content longer than the phone's screen: a taller screen shows all of it,
  // above the tab bar, and the phone's size comes back after the shot.
  const viewport = page.viewportSize();
  const tall = box && viewport && box.y + box.height + margin > viewport.height - tabBar;
  if (tall && box && viewport) {
    await page.setViewportSize({
      width: viewport.width,
      height: Math.ceil(box.y + box.height + margin + tabBar),
    });
    box = await measure();
  }
  if (!box) throw new Error("Nothing to shoot on the page");
  await page.screenshot({
    path: file,
    animations: "disabled",
    clip: {
      x: Math.max(0, box.x - margin),
      y: Math.max(0, box.y - margin),
      width: box.width + 2 * margin,
      height: box.height + 2 * margin,
    },
  });
  if (tall && viewport) await page.setViewportSize(viewport);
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
