import { readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { expect, type Page, test } from "@playwright/test";
import { backendIs } from "./backend";

/** The state of the page's service worker registration. */
function workers(page: Page) {
  return page.evaluate(async () => {
    const registration = await navigator.serviceWorker.getRegistration();
    return {
      controlled: navigator.serviceWorker.controller !== null,
      waiting: registration?.waiting?.state ?? null,
      installing: registration?.installing?.state ?? null,
    };
  });
}

test("APP-7, APP-8: a new version waits for the next start and never reloads the page", async ({
  page,
  context,
}) => {
  await backendIs(context, "up");
  await page.goto("/");
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload();
  expect((await workers(page)).controlled).toBe(true);
  // Marks this page: a reload would remove the mark.
  await page.evaluate(() => {
    document.documentElement.dataset.openSince = "before the update";
  });

  // A new deployment: the built service worker changes on the server.
  const worker = join(dirname(test.info().config.configFile ?? ""), "dist", "sw.js");
  const original = await readFile(worker, "utf8");
  await writeFile(worker, `${original}\n// a new version\n`);
  try {
    await page.evaluate(async () => (await navigator.serviceWorker.getRegistration())?.update());
    await expect
      .poll(async () => (await workers(page)).waiting, "the new version waits")
      .toBe("installed");
  } finally {
    await writeFile(worker, original);
  }
  await page.waitForTimeout(2000);
  expect((await workers(page)).waiting, "it still waits").toBe("installed");
  expect(
    await page.evaluate(() => document.documentElement.dataset.openSince),
    "the page was not reloaded",
  ).toBe("before the update");

  // Every window of the old version closed: the next start runs the new one.
  await page.close();
  const next = await context.newPage();
  await next.goto("/");
  await expect
    .poll(async () => (await workers(next)).waiting, "the new version took over")
    .toBe(null);
  expect((await workers(next)).controlled).toBe(true);
});
