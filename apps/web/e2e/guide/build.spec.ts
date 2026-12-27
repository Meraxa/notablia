import { expect, test } from "@playwright/test";
import { SESSION_STORAGE_KEY } from "../../src/lib/device-data";
import { messages } from "../../src/messages/en";
import { backendIs } from "../build/backend";
import { shoot } from "./shoot";

// The guide's screenshots of the offline page ("Install the app"), since only a
// production build has the service worker that starts the app offline, and of
// the page after an error ("Learn offline and on several devices").

test("offline page", async ({ page, context }) => {
  await backendIs(context, "up");
  await page.goto("/");
  await page.evaluate(() => navigator.serviceWorker.ready);
  await context.setOffline(true);
  await page.reload();
  await expect(page.getByText(messages.offline.offline)).toBeVisible();
  await shoot(page, "offline", { area: "card", section: page.locator("main section") });
});

test("the page after an error", async ({ page, context }) => {
  await backendIs(context, "up");
  await page.addInitScript((sessionKey) => {
    localStorage.setItem(sessionKey, "{}");
    localStorage.setItem("notablia.account", JSON.stringify({ id: "u1", name: "", email: "" }));
    indexedDB.open = () => {
      throw new DOMException("Internal error opening backing store", "UnknownError");
    };
  }, `${SESSION_STORAGE_KEY}:session`);
  await page.goto("/");
  await expect(page.getByRole("heading", { name: messages.broken.title })).toBeVisible();
  await shoot(page, "problem", {
    folder: "learning",
    area: "card",
    section: page.locator("main section"),
  });
});
