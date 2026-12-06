import { expect, test } from "@playwright/test";
import { messages } from "../../src/messages/en";
import { signIn } from "../client";
import { offerInstall, shoot } from "./shoot";

// The guide's screenshots of the account screens: "Create an account" and
// "Install the app". The local stack signs in the test user (ACC-14).

test("sign-in screen", async ({ page }) => {
  await page.goto("/");
  await expect(
    page.getByRole("button", { name: messages.signIn.continueWithGoogle }),
  ).toBeVisible();
  await shoot(page, "sign-in");

  await offerInstall(page);
  await expect(page.getByRole("button", { name: messages.account.install })).toBeVisible();
  await shoot(page, "install");
});

test("signed-in page", async ({ page }) => {
  await page.goto("/");
  expect(await signIn(page)).toBeNull();
  await page.reload();
  await page.getByRole("button", { name: messages.nav.account }).click();
  await expect(page.getByRole("button", { name: messages.signedIn.signOut })).toBeVisible();
  await shoot(page, "signed-in");
});
