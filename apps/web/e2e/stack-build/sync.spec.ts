// Two devices of one account in a production build (docs/architecture/sync.md,
// "How the rules are checked"): each learns offline, both come back online and
// end up with the same cards and the same Today screen; a third signs in
// afresh, waits for the history, and shows the same (SYNC-1 to SYNC-9). An
// answer the account can't read doesn't hold back the others (SYNC-13).
import { createClient } from "@aws-amplifygen3/backend-client-js";
import type { Page } from "@playwright/test";
import { expect, test } from "@playwright/test";
import { messages } from "../../src/messages/en";
import { testUser } from "../client";
import {
  deleteFeeds,
  openCommonFeed,
  previewAs,
  SCIENCE,
  type ServedFeed,
  serveFeed,
} from "../feeds";
import { accountPopover, openAccountMenu, startLearning } from "../home";
import {
  cardsOnDevice,
  device,
  eventsOnDevice,
  learnSome,
  readStore,
  readyOffline,
  today,
} from "./device";
import { signInBuild } from "./sign-in";

const USER = "E2E_SYNC";
let science: ServedFeed;

test.beforeAll(async () => {
  science = await serveFeed(SCIENCE.body);
});

test.afterAll(async () => {
  await science.close();
  await deleteFeeds([science.url]);
});

test("SYNC-1 to SYNC-9: two devices learn offline and end up the same, and a new one loads it all", async ({
  browser,
  context: desk,
  page: deskPage,
}) => {
  // The desk adds a common feed; the other device signs in and loads it (SYNC-9).
  await previewAs(desk, SCIENCE.url, science);
  await signInBuild(desk, deskPage, USER);
  await openCommonFeed(deskPage, SCIENCE);
  await deskPage.getByRole("button", { name: messages.preview.add, exact: true }).click();
  // Back on Today once its items are on the device (SRC-9, DEV-5).
  await expect(startLearning(deskPage)).toBeVisible({
    timeout: 15_000,
  });
  const fresh = await today(deskPage);
  await readyOffline(deskPage);

  const other = await device(browser);
  const otherPage = await other.newPage();
  await signInBuild(other, otherPage, USER);
  await expect(startLearning(otherPage)).toBeVisible({
    timeout: 15_000,
  });
  expect(await today(otherPage)).toBe(fresh);
  await readyOffline(otherPage);

  // Both learn offline, partly the same new cards, with different ratings.
  await desk.setOffline(true);
  await other.setOffline(true);
  await learnSome(deskPage, 3, "3");
  await learnSome(otherPage, 5, "2");
  expect(await eventsOnDevice(deskPage)).toBe(3);
  expect(await eventsOnDevice(otherPage)).toBe(5);

  // Back online, each uploads its own (SYNC-1, SYNC-11).
  await desk.setOffline(false);
  await other.setOffline(false);
  for (const page of [deskPage, otherPage]) {
    await openAccountMenu(page);
    await expect(accountPopover(page).getByText(messages.sync.saved)).toBeVisible({
      timeout: 15_000,
    });
  }

  // At the next start, each fetches the other's and rebuilds its cards from
  // both (SYNC-5, SYNC-6, SYNC-8): the same cards, counts and quotes done.
  for (const page of [deskPage, otherPage]) {
    await page.reload();
    await expect.poll(() => eventsOnDevice(page), { timeout: 15_000 }).toBe(8);
  }
  expect(await cardsOnDevice(otherPage)).toEqual(await cardsOnDevice(deskPage));
  const merged = await today(deskPage);
  expect(merged).not.toBe(fresh);
  expect(await today(otherPage)).toBe(merged);

  // A third device waits for the history before it shows Today (SYNC-9).
  const laptop = await device(browser);
  const laptopPage = await laptop.newPage();
  let release = () => {};
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  await laptop.route(
    (url) => url.pathname.endsWith("/learning_events"),
    async (route) => {
      await held;
      await route.continue();
    },
  );
  await signInBuild(laptop, laptopPage, USER);
  await expect(laptopPage.getByText(messages.firstLoad.loading)).toBeVisible();
  await expect(laptopPage.getByRole("navigation")).toHaveCount(0);
  release();
  await expect(startLearning(laptopPage)).toBeVisible({
    timeout: 15_000,
  });
  expect(await today(laptopPage)).toBe(merged);
  expect(await cardsOnDevice(laptopPage)).toEqual(await cardsOnDevice(deskPage));

  await Promise.all([other.close(), laptop.close()]);
});

/** Gives an answer in the build's local database another revision. */
function setRevision(page: Page, store: string, id: string, revision: string) {
  return page.evaluate(
    (change) =>
      new Promise<void>((resolve, reject) => {
        const open = indexedDB.open("notablia");
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const transaction = open.result.transaction(change.store, "readwrite");
          const events = transaction.objectStore(change.store);
          const get = events.get(change.id);
          get.onsuccess = () => events.put({ ...get.result, revision: change.revision });
          transaction.oncomplete = () => {
            open.result.close();
            resolve();
          };
          transaction.onerror = () => reject(transaction.error);
        };
      }),
    { store, id, revision },
  );
}

test("SYNC-13, SYNC-11: an answer the account can't read holds back no other, and goes up once it can", async ({
  context,
  page,
}) => {
  const account = createClient("http://localhost:3001", "hpk_v1.local", {
    auth: { authMode: "token" },
  });
  const signedIn = await account.auth.signIn.email(testUser("E2E_UNREADABLE"));
  if (signedIn.error) throw new Error(signedIn.error.message);
  /** The IDs of the user's events on the account. */
  const onAccount = async () => {
    const { data, error } = await account.from("learning_events").select("id");
    if (error) throw new Error(error.message);
    return (data as { id: string }[]).map((event) => event.id).sort();
  };

  await previewAs(context, SCIENCE.url, science);
  await signInBuild(context, page, "E2E_UNREADABLE");
  await openCommonFeed(page, SCIENCE);
  await page.getByRole("button", { name: messages.preview.add, exact: true }).click();
  await expect(startLearning(page)).toBeVisible({
    timeout: 15_000,
  });
  await readyOffline(page);
  await context.setOffline(true);
  await learnSome(page, 3, "3");

  type Answer = { id: string; revision: string };
  const answers: (Answer & { store: string })[] = [];
  for (const store of ["reviews", "resurfaceEvents"] as const) {
    const rows = (await readStore(page, store)) as Answer[];
    answers.push(...rows.map(({ id, revision }) => ({ id, revision, store })));
  }
  // The IDs sort by when the answers were given.
  answers.sort((a, b) => a.id.localeCompare(b.id));
  expect(answers).toHaveLength(3);
  const [first, broken, last] = answers as [Answer, Answer & { store: string }, Answer];
  await setRevision(page, broken.store, broken.id, "sha256:broken");

  await context.setOffline(false);
  await openAccountMenu(page);
  await expect(accountPopover(page).getByText(messages.sync.setAside(1))).toBeVisible({
    timeout: 15_000,
  });
  expect(await onAccount()).toEqual([first.id, last.id]);

  // A later start sends it again: here with the answer repaired, as a later version might.
  await setRevision(page, broken.store, broken.id, broken.revision);
  await page.reload();
  await openAccountMenu(page);
  await expect(accountPopover(page).getByText(messages.sync.saved)).toBeVisible({
    timeout: 15_000,
  });
  expect(await onAccount()).toEqual([first.id, broken.id, last.id]);
});
