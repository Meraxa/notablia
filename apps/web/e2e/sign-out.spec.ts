import { expect, type Page, test } from "@playwright/test";
import { messages } from "../src/messages/en";
import { listSessions, sessionId, signIn } from "./client";
import { openAccountMenu, signOutItem } from "./home";

const PENDING = "notablia.pending-sign-out";

/** Signs the page in through the backend client and opens the account menu. */
async function openSignedIn(page: Page) {
  await page.goto("/");
  expect(await signIn(page)).toBeNull();
  await page.reload();
  await openAccountMenu(page);
}

const googleButton = (page: Page) =>
  page.getByRole("button", { name: messages.signIn.continueWithGoogle });

/** Puts account data on the device the way later milestones will: IndexedDB, caches, localStorage. */
function addAccountData(page: Page) {
  return page.evaluate(async () => {
    await new Promise<void>((resolve, reject) => {
      const open = indexedDB.open("notablia-test");
      open.onsuccess = () => {
        open.result.close();
        resolve();
      };
      open.onerror = () => reject(open.error);
    });
    await caches.open("notablia-content");
    await caches.open("workbox-precache-v2-test");
    localStorage.setItem("notablia.settings", "{}");
  });
}

function deviceData(page: Page) {
  return page.evaluate(async () => ({
    databases: (await indexedDB.databases()).map((d) => d.name),
    caches: await caches.keys(),
    keys: Object.keys(localStorage).filter((k) => k.startsWith("notablia.")),
  }));
}

test("ACC-10: signing out deletes the account's data but keeps the app shell", async ({ page }) => {
  await openSignedIn(page);
  await addAccountData(page);

  await signOutItem(page).click();
  await expect(googleButton(page)).toBeVisible();

  expect(await deviceData(page)).toEqual({
    databases: [],
    caches: ["workbox-precache-v2-test"],
    keys: [],
  });
});

test("ACC-8: another account's data is deleted before a different account uses the device", async ({
  page,
}) => {
  await page.goto("/");
  await addAccountData(page);
  await page.evaluate(() =>
    localStorage.setItem(
      "notablia.account",
      JSON.stringify({ id: "someone-else", name: "Someone", email: "someone@example.com" }),
    ),
  );

  await openSignedIn(page);

  const data = await deviceData(page);
  // The app opens its own database again for the new account.
  expect(data.databases).not.toContain("notablia-test");
  expect(data.caches).toEqual(["workbox-precache-v2-test"]);
  expect(data.keys).toEqual(["notablia.account"]);
});

test("ACC-12: signing out offline signs the device out at once and the backend later", async ({
  browser,
}) => {
  const [first, second] = await Promise.all([
    browser.newPage(test.info().project.use),
    browser.newPage(test.info().project.use),
  ]);
  await openSignedIn(first);
  await second.goto("/");
  expect(await signIn(second)).toBeNull();
  const firstSession = await sessionId(first);
  const sessions = async () => ((await listSessions(second)) ?? []).map((s) => s.id);

  // The sign-out request can't reach the backend, as when offline.
  await first.route("**/auth/sign-out", (route) => route.abort("internetdisconnected"));
  await signOutItem(first).click();
  await expect(googleButton(first), "the device is signed out at once").toBeVisible();
  expect(await first.evaluate((key) => localStorage.getItem(key), PENDING)).not.toBeNull();
  expect(await sessions(), "the backend still has the first device's session").toContain(
    firstSession,
  );

  // Back online: the app ends the session on the backend.
  await first.unroute("**/auth/sign-out");
  await first.evaluate(() => window.dispatchEvent(new Event("online")));
  await expect.poll(() => first.evaluate((key) => localStorage.getItem(key), PENDING)).toBeNull();
  expect(await sessions(), "the first device's session ended").not.toContain(firstSession);
});
