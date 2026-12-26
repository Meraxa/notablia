// Statistics from a real day of learning (docs/architecture/statistics.md,
// "How the rules are checked"), in a production build, so the app can start
// again offline. The feed is Learning science basics, which has no lessons,
// so its items are new from the start (CRS-4).
import { NEW_ITEMS_PER_DAY, QUOTES_PER_DAY } from "@notablia/scheduler";
import { expect, type Page, test } from "@playwright/test";
import { messages } from "../../src/messages/en";
import { expectAccessible } from "../accessible";
import {
  deleteFeeds,
  openCommonFeed,
  previewAs,
  SCIENCE,
  type ServedFeed,
  serveFeed,
} from "../feeds";
import { learnAll } from "../learn";
import { signInBuild } from "./sign-in";

const m = messages.statistics;
// Today's quotes: the feed has fewer than QUOTES_PER_DAY (RES-1).
const QUOTES = Math.min(QUOTES_PER_DAY, SCIENCE.policies.resurface ?? 0);
let science: ServedFeed;

test.beforeAll(async () => {
  science = await serveFeed(SCIENCE.body);
});

test.afterAll(async () => {
  await science.close();
  await deleteFeeds([science.url]);
});

/** A card of the Statistics screen, by its heading. */
const card = (page: Page, title: string) =>
  page.locator("section").filter({ has: page.getByRole("heading", { name: title, exact: true }) });

/** The numbers of a chart's days, as screen readers get them (STAT-14). */
async function days(page: Page, title: string): Promise<number[]> {
  const names = await card(page, title).getByRole("listitem").allTextContents();
  return names.map((name) => Number(/: (\d+) cards?$/.exec(name)?.[1]));
}

const sum = (counts: readonly number[]) => counts.reduce((total, count) => total + count, 0);

test("STAT-1, STAT-2, STAT-7, STAT-8, STAT-10, STAT-12: a day of learning shows up in the statistics, also offline", async ({
  context,
  page,
}) => {
  await previewAs(context, SCIENCE.url, science);
  await signInBuild(context, page, "E2E_STATISTICS");
  await openCommonFeed(page, SCIENCE);
  await page.getByRole("button", { name: messages.preview.add, exact: true }).click();
  await expect(page.getByText(String(NEW_ITEMS_PER_DAY), { exact: true })).toBeVisible();

  // STAT-2: a source alone is nothing to show yet.
  await page.getByRole("button", { name: messages.nav.statistics }).click();
  await expect(page.getByText(m.empty)).toBeVisible();
  await page.getByRole("button", { name: messages.nav.today }).click();

  // The first card is rated Easy and comes back in weeks; the others are
  // rated Good twice and come back within days (SCH-2).
  await page.getByRole("button", { name: messages.today.learn }).click();
  await expect(page.getByRole("button", { name: messages.session.showAnswer })).toBeFocused();
  await page.keyboard.press("Space");
  await expect(page.getByRole("button", { name: /^Good/ })).toBeFocused();
  await page.keyboard.press("4");
  const learned = await learnAll(page);
  const good = NEW_ITEMS_PER_DAY - 1;
  expect(learned.cards).toBe(2 * good);
  expect(learned.quotes).toBe(QUOTES);
  await page.getByRole("button", { name: messages.done.backToToday }).click();
  await page.getByRole("button", { name: messages.nav.statistics }).click();

  const expectTheDay = async () => {
    // STAT-6: nothing came back on a later day yet.
    await expect(card(page, m.remembered)).toContainText(m.notEnough(20, 0));

    // STAT-7: each time a card came up, and each quote, all today.
    const answers = 1 + 2 * good + QUOTES;
    await expect(card(page, m.history)).toContainText(m.historyTotal(answers, 1));
    const past = await days(page, m.history);
    expect(past).toHaveLength(30);
    expect(past[29]).toBe(answers);
    expect(sum(past)).toBe(answers);

    // STAT-8: the cards rated Good, each once; the Easy one is due after the 14 days.
    const coming = await days(page, m.forecast);
    expect(coming).toHaveLength(14);
    expect(sum(coming)).toBe(good);
    await expect(card(page, m.forecast)).toContainText(
      m.forecastTotal(coming[0], sum(coming.slice(0, 7))),
    );

    // STAT-10: Easy makes an item known, the feed's other items wait.
    await expect(card(page, m.bySource)).toContainText(SCIENCE.title);
    await expect(card(page, m.bySource).getByRole("listitem")).toHaveText([
      m.known(1),
      m.learning(good),
      m.notStarted((SCIENCE.policies.memorize ?? 0) - NEW_ITEMS_PER_DAY),
    ]);

    // STAT-12
    await expect(card(page, m.quotes)).toContainText(`${QUOTES} ${m.cameBack}`);
  };
  await expectTheDay();
  await expectAccessible(page);

  // STAT-1: started again without a connection, the same numbers from the device.
  await page.evaluate(() => navigator.serviceWorker.ready);
  await context.setOffline(true);
  await page.reload();
  await page.getByRole("button", { name: messages.nav.statistics }).click();
  await expectTheDay();
});
