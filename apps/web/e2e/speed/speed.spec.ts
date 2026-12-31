// How long the user waits with the amounts of DEV-16, next to the limits
// (docs/architecture/device-data.md, "Speed"). Chromium's CPU is throttled
// fourfold to stand in for a slow laptop.
import { expect, type Page, test } from "@playwright/test";
import { messages } from "../../src/messages/en";
import { openAccountPanel, ratingButton, searchField, sectionLink } from "../home";
import { BUILDS, EVENTS, MARKS, RESETS, serveAccount, WORDS } from "./account";

const SLOWDOWN = 4;
const TIMES = 15;

const m = messages.session;
const LEARN = messages.home.startLearning;
const DONT_KNOW = messages.word.dontKnow;
const CONTINUE = messages.word.continue;
/** A card is on screen: one of these is what the user selects next. */
const CARD = [m.showAnswer, DONT_KNOW];

/** Resolves once a button with one of the names is painted, to `performance.now()`. */
function painted(page: Page, names: string[]): Promise<number> {
  return page.evaluate(
    (wanted) =>
      new Promise<number>((resolve) => {
        const there = () =>
          [...document.querySelectorAll("button")].some((button) =>
            wanted.some((name) => button.textContent?.trim().startsWith(name)),
          );
        const done = () =>
          requestAnimationFrame(() => setTimeout(() => resolve(performance.now())));
        if (there()) return done();
        const observer = new MutationObserver(() => {
          if (!there()) return;
          observer.disconnect();
          done();
        });
        observer.observe(document, { childList: true, subtree: true, characterData: true });
      }),
    names,
  );
}

/** Milliseconds from a click to a painted next control (and a new notice for a mark). */
function clickUntil(page: Page, name: string, then: string[], mark = false): Promise<number> {
  return page.evaluate(
    ({ name, then, mark }) =>
      new Promise<number>((resolve, reject) => {
        const buttons = () => [...document.querySelectorAll("button")];
        const label = (button: Element) => button.textContent?.trim() ?? "";
        const target = buttons().find((button) => label(button).startsWith(name));
        if (!target) throw new Error(`no button ${name}`);
        const notice = () =>
          [...document.querySelectorAll("main [role=status]")].find((element) =>
            element.textContent?.startsWith("You won't be asked"),
          )?.textContent;
        const before = mark ? notice() : undefined;
        const observer = new MutationObserver(() => {
          if (mark && (!notice() || notice() === before)) return;
          if (!buttons().some((button) => then.some((wanted) => label(button).startsWith(wanted))))
            return;
          observer.disconnect();
          clearTimeout(timeout);
          requestAnimationFrame(() => setTimeout(() => resolve(performance.now() - start)));
        });
        observer.observe(document, { childList: true, subtree: true, characterData: true });
        const timeout = setTimeout(() => {
          observer.disconnect();
          reject(
            new Error(
              `${name} didn't reach ${then.join(" or ")}: ${buttons().map(label).join(" | ")}`,
            ),
          );
        }, 5000);
        const start = performance.now();
        target.click();
      }),
    { name, then, mark },
  );
}

const has = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true }).isVisible();

for (const [name, url] of Object.entries(BUILDS)) {
  if (!url) continue;
  test(`DEV-16, ${name} build: ${WORDS} words, ${EVENTS} ratings, ${MARKS} marks and ${RESETS} resets`, async ({
    page,
    context,
  }) => {
    const ms = (value: number) => `${Math.round(value)} ms`.padStart(10);
    const report = (what: string, limit: number, times: number[]) => {
      const sorted = [...times].sort((a, b) => a - b);
      const median = sorted[Math.floor(sorted.length / 2)] ?? 0;
      const verdict = median <= limit ? "ok  " : "OVER";
      console.log(
        `${verdict} ${what.padEnd(40)}${ms(median)}${ms(sorted.at(-1) ?? 0)}${ms(limit)}`,
      );
      console.log(`  n=${times.length}: ${times.map(Math.round).join(", ")}`);
    };
    console.log(`\n${`${name} build`.padEnd(45)}    median   slowest     limit`);

    const cdp = await context.newCDPSession(page);
    await cdp.send("Emulation.setCPUThrottlingRate", { rate: SLOWDOWN });
    await serveAccount(page);

    await page.goto(url);
    const loaded = await painted(page, [LEARN]);
    report("First load of a device", 20_000, [
      loaded - (await page.evaluate(() => window.accountReady)),
    ]);

    const today: number[] = [];
    for (let i = 0; i < TIMES; i++) {
      await page.reload();
      // From the start of the navigation: what a user waits after opening the app.
      today.push(await painted(page, [LEARN]));
    }
    report("Home, from opening the app", 1000, today);
    // What the app does in the background after its start is done by then.
    await page.waitForTimeout(3000);

    const learn: number[] = [];
    const answers: number[] = [];
    for (let i = 0; i < TIMES; i++) {
      learn.push(await clickUntil(page, LEARN, CARD));
      for (let card = 0; card < 6; card++) {
        if (await has(page, m.showAnswer)) {
          await page.getByRole("button", { name: m.showAnswer, exact: true }).click();
          await expect(ratingButton(page, 3)).toBeVisible();
          answers.push(await clickUntil(page, m.ratings[3], CARD));
        } else {
          answers.push(await clickUntil(page, DONT_KNOW, [CONTINUE]));
          answers.push(await clickUntil(page, CONTINUE, CARD));
        }
      }
      await page.getByRole("button", { name: m.endSession }).click();
      await painted(page, [LEARN]);
      await page.waitForTimeout(3000);
    }
    report("Start learning, until the first card", 1000, learn);
    report("An answer, until the next card", 100, answers);

    await clickUntil(page, LEARN, CARD);
    // A build to compare with may not have it yet.
    if (await page.getByRole("button", { name: m.neverAskAgain }).isVisible()) {
      const marks: number[] = [];
      for (let i = 0; i < TIMES; i++) {
        // A new card ignores **Never ask again** for half a second (`SETTLE_MS`).
        await page.waitForTimeout(600);
        marks.push(await clickUntil(page, m.neverAskAgain, CARD, true));
      }
      report("A mark, until the next card", 100, marks);
    }
    await page.getByRole("button", { name: m.endSession }).click();
    await painted(page, [LEARN]);
    // The home page takes the focus when it is back, before the search field does.
    await page.waitForTimeout(3000);

    const field = searchField(page);
    await field.click();
    const letters: number[] = [];
    for (const letter of "board game 42") {
      const typed = page.evaluate(
        () =>
          new Promise<number>((resolve) => {
            document.addEventListener(
              "keydown",
              () => {
                const start = performance.now();
                document.addEventListener(
                  "input",
                  () =>
                    requestAnimationFrame(() =>
                      setTimeout(() => resolve(performance.now() - start)),
                    ),
                  { once: true },
                );
              },
              { once: true, capture: true },
            );
          }),
      );
      await page.waitForTimeout(100);
      await page.keyboard.press(letter);
      letters.push(await typed);
    }
    report("A letter in Search, until its results", 100, letters);

    const statistics: number[] = [];
    for (let i = 0; i < TIMES; i++) {
      // Measure the deferred Progress read from the first paint of the home page.
      await page.reload();
      await painted(page, [LEARN]);
      const title = page.getByRole("heading", { name: messages.statistics.history, exact: true });
      const start = await page.evaluate(() => performance.now());
      await title.waitFor();
      await sectionLink(page, "progress").click();
      statistics.push((await page.evaluate(() => performance.now())) - start);
    }
    report("Progress, after home first paints", 2000, statistics);

    await openAccountPanel(page, "settings");
    const files: number[] = [];
    for (let i = 0; i < TIMES; i++) {
      const downloading = page.waitForEvent("download");
      const start = Date.now();
      await page.getByRole("button", { name: messages.progress.download }).click();
      await downloading;
      files.push(Date.now() - start);
      await expect(page.getByRole("button", { name: messages.progress.download })).toBeVisible();
    }
    report("The progress file", 5000, files);
  });
}
