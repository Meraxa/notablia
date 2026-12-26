import { expect, test } from "@playwright/test";
import { SESSION_STORAGE_KEY } from "../../src/lib/device-data";
import { messages } from "../../src/messages/en";
import { expectAccessible } from "../accessible";
import { backendIs } from "./backend";

test("APP-10: an app that can't open its local database says so and offers Reload", async ({
  page,
  context,
}) => {
  await backendIs(context, "up");
  await page.addInitScript((sessionKey) => {
    localStorage.setItem(sessionKey, "{}");
    localStorage.setItem("notablia.account", JSON.stringify({ id: "u1", name: "", email: "" }));
    // The database can't be opened until the page was reloaded once.
    if (sessionStorage.getItem("reloaded")) return;
    sessionStorage.setItem("reloaded", "yes");
    indexedDB.open = () => {
      throw new DOMException("Internal error opening backing store", "UnknownError");
    };
  }, `${SESSION_STORAGE_KEY}:session`);
  await page.goto("/");
  await expect(page.getByRole("heading", { name: messages.broken.title })).toBeVisible();
  await expect(page.getByText(messages.broken.body)).toBeVisible();
  await expectAccessible(page);

  await page.getByRole("button", { name: messages.broken.reload }).click();
  await expect(
    page.getByRole("button", { name: messages.signIn.continueWithGoogle }),
  ).toBeVisible();
});
