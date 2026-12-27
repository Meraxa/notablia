import { expect, type Page, test } from "@playwright/test";
import { messages } from "../src/messages/en";
import { expectAccessible } from "./accessible";
import { signIn } from "./client";
import { accountPopover, openAccountMenu, signOutItem } from "./home";

/**
 * Replaces Google with a stub that sends the browser straight back to the
 * backend's callback with the given error, as Google does after a cancel or a
 * failure (docs/architecture/accounts.md, "How the rules are checked").
 */
async function stubGoogle(page: Page, error: string) {
  await page.route("https://accounts.google.com/**", (route) => {
    const params = new URL(route.request().url()).searchParams;
    const back = new URL(params.get("redirect_uri") ?? "");
    back.searchParams.set("error", error);
    back.searchParams.set("state", params.get("state") ?? "");
    return route.fulfill({ status: 302, headers: { location: back.href } });
  });
}

const googleButton = (page: Page) =>
  page.getByRole("button", { name: messages.signIn.continueWithGoogle });

test("ACC-1: the signed-out app offers Google sign-in only", async ({ page }) => {
  await page.goto("/");
  await expect(googleButton(page)).toBeVisible();
  await expect(page.getByRole("textbox")).toHaveCount(0);
  await expectAccessible(page);
});

test("ACC-4: cancelling at Google comes back to sign-in with a note", async ({ page }) => {
  await stubGoogle(page, "access_denied");
  await page.goto("/");
  await googleButton(page).click();
  await expect(page.getByRole("status")).toHaveText(messages.signIn.cancelled);
  await expect(googleButton(page)).toBeEnabled();
  expect(new URL(page.url()).search, "the note's markers leave the address").toBe("");
  await expectAccessible(page);

  await page.reload();
  await expect(googleButton(page)).toBeVisible();
  await expect(page.getByRole("status"), "a reload doesn't repeat the note").toHaveCount(0);
});

test("ACC-5: an error at Google comes back to sign-in with a note", async ({ page }) => {
  await stubGoogle(page, "server_error");
  await page.goto("/");
  await googleButton(page).click();
  await expect(page.getByRole("status")).toHaveText(messages.signIn.failed);
});

test("ACC-6, HOME-3: a signed-in device shows home, and its account menu shows the email address", async ({
  page,
}) => {
  await page.goto("/");
  expect(await signIn(page)).toBeNull();
  await page.reload();
  const account = page.getByRole("button", { name: messages.accountMenu.name });
  await expect(account).toBeVisible();
  await expectAccessible(page);

  await openAccountMenu(page);
  await expect(
    accountPopover(page).getByText(process.env.E2E_EMAIL ?? "", { exact: true }),
  ).toBeVisible();
  await expect(signOutItem(page)).toBeVisible();
  await expectAccessible(page);
});
