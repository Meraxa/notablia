import { type BrowserContext, expect, type Locator, type Page, test } from "@playwright/test";
import { messages } from "../../src/messages/en";
import { librarySource, selectName, startLearning } from "../home";
import { BUILDS, keepBrowseMedia, LEARNED, SPEED_SOURCE, serveAccount, WORDS } from "./account";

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

/** Milliseconds from a click until the panel says `status` and the first word's row is as expected. */
function clickUntil(
  target: Locator,
  { status, row, checked }: { status: string; row?: string; checked?: boolean },
) {
  return target.evaluate(
    (element, { status, row, checked }) =>
      new Promise<number>((resolve, reject) => {
        const there = () => {
          const word = document.querySelector("#select-item-word-0");
          return (
            [...document.querySelectorAll("[role=dialog] [role=status]")].some(
              ({ textContent }) => textContent === status,
            ) &&
            (row === undefined || word?.textContent?.endsWith(row)) &&
            (checked === undefined || word?.getAttribute("aria-checked") === String(checked))
          );
        };
        const start = performance.now();
        const look = () => {
          if (there()) setTimeout(() => resolve(performance.now() - start));
          else if (performance.now() - start < 60_000) requestAnimationFrame(look);
          else reject(new Error(`The panel never said: ${status}`));
        };
        if (element instanceof HTMLElement) element.click();
        requestAnimationFrame(look);
      }),
    { status, row, checked },
  );
}

/** Opens **Select items** of the measured source on a device with the account's data. */
async function openSelect(page: Page, context: BrowserContext) {
  await ready(page, context, BUILDS.this);
  await page.bringToFront();
  await librarySource(page, SPEED_SOURCE).click();
  const panel = page.getByRole("dialog");
  await panel.getByRole("button", { name: selectName(0) }).click();
  await expect(panel.locator("#select-item-word-0")).toBeVisible();
  return panel;
}

/** Waits until every event is saved to the account, so an action isn't measured with an upload. */
async function saved(page: Page) {
  await page.waitForFunction(
    () =>
      new Promise<boolean>((resolve) => {
        const open = indexedDB.open("notablia");
        open.onsuccess = () => {
          const stores = ["markEvents", "resetEvents"];
          const transaction = open.result.transaction(stores);
          const counts = stores.map((name) =>
            transaction.objectStore(name).index("unsaved").count(),
          );
          transaction.oncomplete = () => {
            open.result.close();
            resolve(counts.every(({ result }) => result === 0));
          };
        };
      }),
    undefined,
    { polling: 1000, timeout: 60_000 },
  );
  // The sync then fetches, and the page reads what changed.
  await page.waitForTimeout(3000);
}

test(`DEV-16, SRC-42, SRC-44: select ${WORDS} words`, async ({ page, context }) => {
  const panel = await openSelect(page, context);
  const { selectAll, selected, clear } = messages.selectItems;
  const row: number[] = [];
  const all: number[] = [];
  for (let i = 0; i < SAMPLES; i++) {
    const word = panel.locator("#select-item-word-0");
    row.push(await clickUntil(word, { status: selected(1), checked: true }));
    const every = panel.getByRole("button", { name: selectAll(WORDS) });
    all.push(await clickUntil(every, { status: selected(WORDS) }));
    await panel.getByRole("button", { name: clear }).click();
  }
  report("A row selected", row, 100);
  report("Select all", all, 100);
});

test(`DEV-16, SRC-46, SRC-47: mark, undo and start over with ${WORDS} words`, async ({
  browser,
}) => {
  const { selectAll, selected, more, done } = messages.selectItems;
  const { neverAskAgain, undo } = messages.session;
  const { neverAsked, notStarted } = m.states;
  const mark: number[] = [];
  const taken: number[] = [];
  const over: number[] = [];
  const markedOver: number[] = [];
  // Each time on a device of its own: a start over leaves nothing to start over with.
  for (const marked of [false, true, false, true, false, true]) {
    const context = await browser.newContext(test.info().project.use);
    const page = await context.newPage();
    const panel = await openSelect(page, context);
    const button = (name: string) => panel.getByRole("button", { name });
    const everyWord = () => button(selectAll(WORDS)).click();
    const choose = async (name: string) => {
      await button(more).click();
      await page.getByRole("button", { name, exact: true }).click();
    };
    // The words marked before are taken back, so that every action changes all.
    await everyWord();
    await choose(messages.search.learnAgain);
    await button(undo).waitFor();
    await everyWord();
    await saved(page);
    const shown = { status: done.mark(WORDS), row: neverAsked };
    mark.push(await clickUntil(button(neverAskAgain), shown));
    await saved(page);
    const again = { status: selected(WORDS), checked: true };
    taken.push(await clickUntil(button(undo), again));
    // Undo selects them again.
    if (marked) {
      await clickUntil(button(neverAskAgain), shown);
      await everyWord();
    }
    await choose(messages.startOver.action);
    await saved(page);
    const confirm = page.getByRole("alertdialog").getByRole("button", {
      name: messages.startOver.action,
    });
    const time = await clickUntil(confirm, {
      status: done.reset(marked ? WORDS : LEARNED),
      row: notStarted,
    });
    (marked ? markedOver : over).push(time);
    await context.close();
  }
  report(`Never ask again for ${WORDS} words`, mark, 5000);
  report(`Undo for ${WORDS} words`, taken, 5000);
  report(`Start over with ${LEARNED} learned words`, over, 5000);
  report(`Start over with ${WORDS} marked words`, markedOver, 5000);
});
