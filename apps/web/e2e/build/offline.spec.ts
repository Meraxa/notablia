import { expect, type Page, test } from "@playwright/test";
import { messages } from "../../src/messages/en";
import { backendIs } from "./backend";

const signInButton = (page: Page) =>
  page.getByRole("button", { name: messages.signIn.continueWithGoogle });
const tryAgain = (page: Page) => page.getByRole("button", { name: messages.offline.tryAgain });

test("APP-4, APP-5, APP-6: the app starts offline and goes on once back online", async ({
  page,
  context,
}) => {
  await backendIs(context, "up");
  await page.goto("/");
  await expect(signInButton(page)).toBeVisible();
  await page.evaluate(() => navigator.serviceWorker.ready);

  await context.setOffline(true);
  await page.reload();
  await expect(
    page.getByText(messages.offline.offline),
    "the app shell starts offline",
  ).toBeVisible();
  await expect(tryAgain(page)).toBeVisible();

  await context.setOffline(false);
  await expect(signInButton(page), "back online, the app goes on by itself").toBeVisible();
});

test("APP-5: an unreachable backend has its own text, and Try again checks again", async ({
  page,
  context,
}) => {
  await backendIs(context, "down");
  await page.goto("/");
  await expect(page.getByText(messages.offline.unreachable)).toBeVisible();

  await backendIs(context, "up");
  await tryAgain(page).click();
  await expect(signInButton(page)).toBeVisible();
});
