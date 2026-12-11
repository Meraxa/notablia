// Settings in the app on the local stack (docs/architecture/settings.md, "How
// the rules are checked"): a change applies on the device at once and reaches
// the account, and a change on the account reaches the device.
import { createClient } from "@aws-amplifygen3/backend-client-js";
import { expect, test } from "@playwright/test";
import { messages } from "../../src/messages/en";
import { expectAccessible } from "../accessible";
import { signIn, testUser } from "../client";

const m = messages.settings;

/** The user's own client, as another device of theirs would have. */
async function otherDevice() {
  const { email, password } = testUser("E2E_SETTINGS");
  const client = createClient("http://localhost:3001", "hpk_v1.local", {
    auth: { authMode: "token" },
  });
  const { error } = await client.auth.signIn.email({ email, password });
  if (error) throw new Error(error.message);
  return client;
}

test("SET-3, SET-4, SET-5: a change applies at once, reaches the account, and the account's come back", async ({
  page,
}) => {
  await page.goto("/");
  expect(await signIn(page, "E2E_SETTINGS")).toBeNull();
  await page.reload();
  await page.getByRole("button", { name: messages.nav.account }).click();
  const size = page.getByRole("group", { name: m["session-size"].label });
  await expect(size.getByText("20", { exact: true })).toBeVisible();
  await expectAccessible(page);

  // SET-3, SET-4: applied at once, then sent to the account.
  await size.getByRole("button", { name: m["session-size"].more }).click();
  await expect(size.getByText("21", { exact: true })).toBeVisible();
  const device = await otherDevice();
  await expect
    .poll(async () => {
      const { data } = await device.from("settings").select("name, value");
      return data;
    })
    .toEqual([{ name: "session-size", value: 21 }]);

  // SET-5: a later change on another device reaches this one at its next start.
  const saved = await device.rpc("save_settings", {
    p_changes: [{ name: "quotes-per-day", value: 5, changed_at: new Date().toISOString() }],
  });
  expect(saved.error).toBeNull();
  await page.reload();
  await page.getByRole("button", { name: messages.nav.account }).click();
  const quotes = page.getByRole("group", { name: m["quotes-per-day"].label });
  await expect(quotes.getByText("5", { exact: true })).toBeVisible();
  await expect(size.getByText("21", { exact: true })).toBeVisible();
});
