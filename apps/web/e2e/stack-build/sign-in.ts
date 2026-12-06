import type { BrowserContext, Page } from "@playwright/test";
import { SESSION_STORAGE_KEY } from "../../src/lib/device-data";
import { signIn, type TestUser } from "../client";

const DEV_SERVER = "http://localhost:5173";

/**
 * Signs the build open in `page` in as a test user. A build has only the
 * Google button, so the test user signs in on the dev server (ACC-14), and the
 * build gets that session the way the backend client keeps it.
 */
export async function signInBuild(context: BrowserContext, page: Page, user: TestUser) {
  const dev = await context.newPage();
  await dev.goto(DEV_SERVER);
  const failure = await signIn(dev, user);
  if (failure) throw new Error(failure);
  const key = `${SESSION_STORAGE_KEY}:session`;
  const session = await dev.evaluate((name) => localStorage.getItem(name), key);
  await dev.close();
  if (!session) throw new Error("the dev server kept no session");

  await page.goto("/");
  await page.evaluate(([name, value]) => localStorage.setItem(name, value), [key, session]);
  await page.reload();
}

/** How many sources the build's local database holds (DEV-5). */
export function sourcesOnDevice(page: Page): Promise<number> {
  return page.evaluate(
    () =>
      new Promise<number>((resolve, reject) => {
        const open = indexedDB.open("notablia");
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const count = open.result.transaction("sources").objectStore("sources").count();
          count.onsuccess = () => {
            resolve(count.result);
            open.result.close();
          };
          count.onerror = () => reject(count.error);
        };
      }),
  );
}
