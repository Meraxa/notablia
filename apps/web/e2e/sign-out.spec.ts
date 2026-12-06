import { expect, type Page, test } from "@playwright/test";
import { messages } from "../src/messages/en";
import { listSessions, sessionId, signIn } from "./client";

const PENDING = "notablia.pending-sign-out";

/** Signs the page in through the backend client and opens the Account screen. */
async function openSignedIn(page: Page) {
  await page.goto("/");
  expect(await signIn(page)).toBeNull();
  await page.reload();
  await page.getByRole("button", { name: messages.nav.account }).click();
  await expect(page.getByText(messages.signedIn.signedInAs)).toBeVisible();
}

const signOutButton = (page: Page) => page.getByRole("button", { name: messages.signedIn.signOut });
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

  await signOutButton(page).click();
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
  const [phone, laptop] = await Promise.all([browser.newPage(), browser.newPage()]);
  await openSignedIn(phone);
  await laptop.goto("/");
  expect(await signIn(laptop)).toBeNull();
  const phoneSession = await sessionId(phone);
  const sessions = async () => ((await listSessions(laptop)) ?? []).map((s) => s.id);

  // The sign-out request can't reach the backend, as when offline.
  await phone.route("**/auth/sign-out", (route) => route.abort("internetdisconnected"));
  await signOutButton(phone).click();
  await expect(googleButton(phone), "the device is signed out at once").toBeVisible();
  expect(await phone.evaluate((key) => localStorage.getItem(key), PENDING)).not.toBeNull();
  expect(await sessions(), "the backend still has the phone's session").toContain(phoneSession);

  // Back online: the app ends the session on the backend.
  await phone.unroute("**/auth/sign-out");
  await phone.evaluate(() => window.dispatchEvent(new Event("online")));
  await expect.poll(() => phone.evaluate((key) => localStorage.getItem(key), PENDING)).toBeNull();
  expect(await sessions(), "the phone's session ended").not.toContain(phoneSession);
});
