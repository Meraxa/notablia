import { expect, test } from "@playwright/test";
import { messages } from "../../src/messages/en";
import { backendIs } from "../build/backend";
import { shoot } from "./shoot";

// The guide's screenshot of the offline page ("Install the app"): only a
// production build has the service worker that starts the app offline.

test("offline page", async ({ page, context }) => {
  await backendIs(context, "up");
  await page.goto("/");
  await page.evaluate(() => navigator.serviceWorker.ready);
  await context.setOffline(true);
  await page.reload();
  await expect(page.getByText(messages.offline.offline)).toBeVisible();
  await shoot(page, "offline");
});
