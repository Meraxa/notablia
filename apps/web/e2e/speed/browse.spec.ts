import { type BrowserContext, expect, type Page, test } from "@playwright/test";
import { messages } from "../../src/messages/en";
import { librarySource, startLearning } from "../home";
import { BUILDS, keepBrowseMedia, SPEED_SOURCE, serveAccount, WORDS } from "./account";

const SAMPLES = 15;
const SLOWDOWN = 4;
const m = messages.sourceItems;

declare global {
  interface Window {
    browseKey?: Promise<number>;
  }
}

async function ready(page: Page, context: BrowserContext, url: string) {
  await serveAccount(page, true);
  await page.goto(url);
  await expect(startLearning(page)).toBeVisible({ timeout: 60_000 });
  await keepBrowseMedia(page);
  const cdp = await context.newCDPSession(page);
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: SLOWDOWN });
}

/** A cold panel open on a warmed device, to the actual DOM updates and their paints. */
async function openSample(page: Page, rows: boolean) {
  await page.bringToFront();
  await page.reload();
  await expect(startLearning(page)).toBeVisible();
  // Wait for detached reads on Home before comparing panel work on the two builds.
  await expect(
    page.getByRole("heading", { name: messages.statistics.history, exact: true }),
  ).toBeVisible();
  return librarySource(page, SPEED_SOURCE).evaluate(
    (target, { pause, rows }) => {
      if (!(target instanceof HTMLElement)) throw new Error("Missing source control");
      return new Promise<{ panel: number; rows: number }>((resolve) => {
        const values = { panel: 0, rows: 0 };
        const queued = new Set<keyof typeof values>();
        const stamp = (key: keyof typeof values) => {
          if (queued.has(key)) return;
          queued.add(key);
          requestAnimationFrame(() =>
            setTimeout(() => {
              values[key] = performance.now() - start;
              if (values.panel && (!rows || values.rows)) {
                observer.disconnect();
                resolve(values);
              }
            }),
          );
        };
        const observer = new MutationObserver(() => {
          const dialog = document.querySelector("[role=dialog]");
          if (!dialog) return;
          if ([...dialog.querySelectorAll("button")].some((button) => button.textContent === pause))
            stamp("panel");
          if (rows && dialog.querySelector("#source-item-word-0")) stamp("rows");
        });
        observer.observe(document, { childList: true, subtree: true, characterData: true });
        const start = performance.now();
        target.click();
      });
    },
    { pause: messages.source.pause, rows },
  );
}

async function typeSample(page: Page, key: string, first: number) {
  await page.evaluate((id) => {
    window.browseKey = new Promise((resolve) => {
      document.addEventListener(
        "keydown",
        () => {
          const start = performance.now();
          const observer = new MutationObserver(() => {
            if (document.querySelector("button[id^=source-item-]")?.id !== id) return;
            observer.disconnect();
            requestAnimationFrame(() => setTimeout(() => resolve(performance.now() - start)));
          });
          observer.observe(document, {
            childList: true,
            subtree: true,
            attributes: true,
            attributeFilter: ["id"],
          });
        },
        { capture: true, once: true },
      );
    });
  }, `source-item-word-${first}`);
  await page.keyboard.press(key);
  const time = await page.evaluate(() => window.browseKey);
  if (time === undefined) throw new Error("Missing keystroke measurement");
  return time;
}

function report(label: string, times: number[], limit?: number) {
  const sorted = times.toSorted((a, b) => a - b);
  const median = sorted[Math.floor(times.length / 2)] ?? 0;
  console.log(
    `${label}: n=${times.length}, median=${median.toFixed(1)} ms, slowest=${(sorted.at(-1) ?? 0).toFixed(1)} ms${limit === undefined ? "" : `, limit=${limit} ms, ${median <= limit ? "ok" : "OVER"}`}`,
  );
  console.log(`${label} samples: ${times.map((time) => time.toFixed(1)).join(", ")}`);
}

test(`DEV-16, SRC-34: browse one source of ${WORDS} words`, async ({ page, context }) => {
  await ready(page, context, BUILDS.this);
  const other = BUILDS.other && (await context.newPage());
  if (other) await ready(other, context, BUILDS.other as string);
  const old: number[] = [];
  const panel: number[] = [];
  const rows: number[] = [];
  const first: number[] = [];
  const later: number[] = [];
  async function measure() {
    const opened = await openSample(page, true);
    panel.push(opened.panel);
    rows.push(opened.rows);
    await page.getByRole("textbox", { name: m.filter }).focus();
    first.push(await typeSample(page, "6", 6));
    later.push(await typeSample(page, "7", 67));
  }
  for (let i = 0; i < SAMPLES; i++) {
    if (other && i % 2 === 0) old.push((await openSample(other, false)).panel);
    await measure();
    if (other && i % 2 === 1) old.push((await openSample(other, false)).panel);
  }
  if (old.length) report("Panel content, other build", old);
  report("Panel content", panel);
  report("First rows", rows, 1000);
  report("First letter", first, 100);
  report("Later letter", later, 100);
});
