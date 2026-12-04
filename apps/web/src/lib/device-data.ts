import { PENDING_SIGN_OUT_KEY } from "./pending-sign-out";

// The account's data on this device (ACC-8, ACC-10, ACC-11).
// docs/architecture/accounts.md, "How sign-out works".

const APP_KEY_PREFIX = "notablia.";
const ACCOUNT_KEY = "notablia.account";
/** The service worker's cache of the app shell, which stays so the app opens offline. */
const APP_SHELL_CACHE_PREFIX = "workbox-precache";

function deleteDatabase(name: string): Promise<void> {
  return new Promise((resolve) => {
    const request = indexedDB.deleteDatabase(name);
    request.onsuccess = request.onerror = request.onblocked = () => resolve();
  });
}

/**
 * Deletes the account's data from the device (ACC-10): every IndexedDB
 * database, every cache but the app shell, and the app's `localStorage` keys
 * except a sign-out still waiting for the backend.
 */
export async function clearAccountData(): Promise<void> {
  if (typeof indexedDB !== "undefined" && "databases" in indexedDB) {
    const databases = await indexedDB.databases();
    await Promise.all(databases.flatMap(({ name }) => (name ? [deleteDatabase(name)] : [])));
  }
  if (typeof caches !== "undefined") {
    const names = await caches.keys();
    await Promise.all(
      names
        .filter((name) => !name.startsWith(APP_SHELL_CACHE_PREFIX))
        .map((name) => caches.delete(name)),
    );
  }
  for (const key of Object.keys(localStorage)) {
    if (key.startsWith(APP_KEY_PREFIX) && key !== PENDING_SIGN_OUT_KEY)
      localStorage.removeItem(key);
  }
}

/**
 * Marks the device's data as the signed-in account's. Data that a different
 * account left behind, for example after its session expired, is deleted first (ACC-8).
 */
export async function claimDeviceFor(accountId: string): Promise<void> {
  const previous = localStorage.getItem(ACCOUNT_KEY);
  if (previous !== null && previous !== accountId) await clearAccountData();
  localStorage.setItem(ACCOUNT_KEY, accountId);
}

/**
 * Reviews on this device that haven't reached the account in the cloud (ACC-11).
 * Reviews arrive with milestone M3; until then the device holds none.
 */
export function unsavedReviewCount(): number {
  return 0;
}
