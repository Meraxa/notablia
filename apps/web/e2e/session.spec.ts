import { expect, test } from "@playwright/test";
import { listSessions, sessionId, signIn, signOut, signUp } from "./client";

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
  const [first, second] = await Promise.all([
    browser.newPage(test.info().project.use),
    browser.newPage(test.info().project.use),
  ]);
  for (const device of [first, second]) {
    await device.goto("/");
    expect(await signIn(device)).toBeNull();
  }
  const firstSession = await sessionId(first);
  const secondSession = await sessionId(second);

  await signOut(first);

  expect(await listSessions(first), "the first device is signed out").toBeNull();
  const ids = ((await listSessions(second)) ?? []).map((s) => s.id);
  expect(ids, "the first device's session ended").not.toContain(firstSession);
  expect(ids, "the second device's session goes on").toContain(secondSession);
});

test("ACC-14: nobody can sign up with email and password", async ({ page }) => {
  const error = await signUp(page, `someone-${Date.now()}@example.com`, "Sign-up-attempt-1");
  expect(error).toBe("EMAIL_PASSWORD_SIGN_UP_DISABLED");
});
