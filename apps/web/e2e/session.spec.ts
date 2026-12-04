import { expect, test } from "@playwright/test";
import { listSessions, signIn, signOut, signUp } from "./client";

const DAY = 24 * 60 * 60 * 1000;

test.beforeEach(async ({ page }) => {
  await page.goto("/");
});

test("ACC-7: a session lasts 365 days", async ({ page }) => {
  expect(await signIn(page)).toBeNull();
  const sessions = (await listSessions(page)) ?? [];
  const newest = sessions.toSorted((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))[0];
  const days = (Date.parse(newest.expiresAt) - Date.parse(newest.createdAt)) / DAY;
  expect(days).toBeCloseTo(365, 1);
});

test("ACC-9: signing out ends this device's session only", async ({ browser }) => {
  const [phone, laptop] = await Promise.all([browser.newPage(), browser.newPage()]);
  for (const device of [phone, laptop]) {
    await device.goto("/");
    expect(await signIn(device)).toBeNull();
  }
  const before = (await listSessions(laptop)) ?? [];

  await signOut(phone);

  expect(await listSessions(phone), "the phone is signed out").toBeNull();
  const after = (await listSessions(laptop)) ?? [];
  expect(after, "the laptop is still signed in").not.toHaveLength(0);
  // Other tests sign in meanwhile, so compare sessions by id, not by count.
  const ended = before.filter((session) => !after.some((s) => s.id === session.id));
  expect(ended, "exactly one session ended: the phone's").toHaveLength(1);
});

test("ACC-14: nobody can sign up with email and password", async ({ page }) => {
  const error = await signUp(page, `someone-${Date.now()}@example.com`, "Sign-up-attempt-1");
  expect(error).toBe("EMAIL_PASSWORD_SIGN_UP_DISABLED");
});
