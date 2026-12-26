// Content updates, pausing and removing on the local stack, through the app's
// screens (docs/architecture/content-updates.md and sources.md, "How the
// rules are checked"). The test serves one feed and changes it between
// versions; its user is its own, so nothing else is checked or learned.
import { randomUUID } from "node:crypto";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { createClient } from "@aws-amplifygen3/backend-client-js";
import { revision } from "@notablia/feed";
import { expect, type Page, test } from "@playwright/test";
import { messages } from "../../src/messages/en";
import { expectAccessible } from "../accessible";
import { signIn } from "../client";
import { deleteFeeds } from "../feeds";

const admin = createClient("http://localhost:3001", {
  awsCredentialsProvider: async () => ({ accessKeyId: "local", secretAccessKey: "local" }),
});

const run = randomUUID().slice(0, 8);
const title = `Updated notes ${run}`;
let server: Server;
let url: string;
let body = "";

type Concept = [id: string, term: string, explanation: string];

/** Serves a new version of the feed from now on. */
async function publish(concepts: readonly Concept[]) {
  const items = [];
  for (const [id, term, explanation] of concepts) {
    const item = { kind: "concept" as const, id, policy: "memorize", term, body: explanation };
    items.push({ ...item, revision: await revision(item) });
  }
  body = JSON.stringify({ format: 1, source: { title, language: "en" }, items });
}

/**
 * Makes the feed due for a check, as an hour after its last fetch (UPD-2), and
 * lets its subscriber's next check run, as a minute after the last (UPD-24).
 */
async function makeDue() {
  const earlier = new Date(Date.now() - 2 * 3_600_000).toISOString();
  const feed = await admin
    .from("feeds")
    .update({ fetched_at: earlier })
    .eq("url", url)
    .select("id")
    .single();
  if (feed.error) throw new Error(feed.error.message);
  const owners = await admin
    .from("subscriptions")
    .select("owner_id")
    .eq("feed_id", (feed.data as { id: string }).id);
  if (owners.error) throw new Error(owners.error.message);
  for (const { owner_id } of owners.data as Array<{ owner_id: string }>) {
    const { error } = await admin.from("source_checks").delete().eq("owner_id", owner_id);
    if (error) throw new Error(error.message);
  }
}

const ALPHA: Concept = ["alpha", "Alpha", "The first letter of the Greek alphabet, written α."];
const BETA: Concept = ["beta", "Beta", "The second letter of the Greek alphabet, written β."];
const GAMMA: Concept = ["gamma", "Gamma", "The third letter of the Greek alphabet, written γ."];
const DELTA: Concept = ["delta", "Delta", "The fourth letter of the Greek alphabet, written δ."];
const EPSILON: Concept = ["epsilon", "Epsilon", "The fifth letter, written ε."];
const ALPHA_REWRITTEN: Concept = [
  "alpha",
  "Alpha",
  "A software release before beta: feature complete in parts, tested only inside its team.",
];
const GAMMA_FIXED: Concept = [
  "gamma",
  "Gamma",
  "The third letter of the Greek alphabet, which is written γ.",
];

test.beforeAll(async () => {
  server = createServer((_request, response) => response.end(body));
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  url = `http://localhost:${(server.address() as AddressInfo).port}/${run}/learn.json`;
  await publish([ALPHA, BETA, GAMMA]);
});

test.afterAll(async () => {
  await new Promise((resolve) => server.close(resolve));
  await deleteFeeds([url]);
});

test.describe.configure({ mode: "serial" });

/** Opens the app as the test's user, which checks for updates at start (UPD-1). */
async function open(page: Page) {
  await page.goto("/");
  expect(await signIn(page, "E2E_CONTENT")).toBeNull();
  await page.reload();
}

/** An item's status line in Search (SEARCH-13). */
async function statusOf(page: Page, term: string) {
  await page.getByRole("button", { name: messages.nav.search }).click();
  await page.getByLabel(messages.search.field).fill(term);
  await page.getByRole("button", { name: new RegExp(`^${term}`) }).click();
  const status = page.getByText(
    new RegExp(`^(${messages.search.status.new}|${messages.search.status.due}|Next review)`),
  );
  await expect(status).toBeVisible();
  const text = (await status.textContent()) ?? "";
  // The query stays (SEARCH-15); the next lookup replaces it.
  await page.getByLabel(messages.search.field).fill("");
  return text;
}

async function openSource(page: Page) {
  await page.getByRole("button", { name: /^Sources/ }).click();
  await page.getByRole("button", { name: new RegExp(title) }).click();
  await expect(page.getByRole("heading", { level: 1, name: title })).toBeVisible();
}

test("a source is added and two of its items are learned", async ({ page }) => {
  await open(page);
  await page.getByRole("button", { name: messages.today.addSource }).click();
  await page.getByLabel(messages.addSource.feedAddress).fill(url);
  await page.getByRole("button", { name: messages.addSource.check }).click();
  await page.getByRole("button", { name: messages.preview.add, exact: true }).click();
  await page.getByRole("button", { name: messages.today.learn }).click();
  // New items come in feed order: Alpha, then Beta (SCH-6).
  for (const term of ["Alpha", "Beta"]) {
    await expect(page.getByRole("heading", { name: term })).toBeVisible();
    await page.keyboard.press("Space");
    await expect(page.getByRole("button", { name: /^Good/ })).toBeFocused();
    await page.keyboard.press("3");
  }
  await page.getByRole("button", { name: messages.session.endSession }).click();
  expect(await statusOf(page, "Alpha")).not.toBe(messages.search.status.new);
  expect(await statusOf(page, "Beta")).not.toBe(messages.search.status.new);
});

test("UPD-15, UPD-16, UPD-19, UPD-22: an update is reviewed, a big change starts over, and a removed item keeps its progress", async ({
  page,
}) => {
  await publish([ALPHA_REWRITTEN, GAMMA_FIXED, DELTA]);
  await makeDue();
  await open(page);

  // Today names the source; Sources is marked (UPD-18, UPD-19).
  await expect(page.getByText(messages.today.updates([title]))).toBeVisible();
  await expect(page.getByRole("button", { name: messages.nav.sourcesMarked })).toBeVisible();
  await page.getByRole("button", { name: messages.today.review }).click();
  await expect(page.getByText(messages.updates.big(1))).toBeVisible();
  await page.getByRole("button", { name: messages.updates.showChanges }).click();

  await expect(page.getByRole("heading", { name: messages.changes.added(1) })).toBeVisible();
  await expect(page.getByRole("heading", { name: messages.changes.changed(2) })).toBeVisible();
  await expect(page.getByRole("heading", { name: messages.changes.removed(1) })).toBeVisible();
  // Alpha was learned and rewritten: a big change, started over by default.
  // Gamma wasn't learned: nothing to start over (UPD-9, UPD-10).
  const alpha = page.getByRole("switch", { name: messages.changes.startOverFor("Alpha") });
  await expect(alpha).toHaveAttribute("aria-checked", "true");
  await expect(
    page.getByRole("switch", { name: messages.changes.startOverFor("Gamma") }),
  ).toHaveCount(0);
  await page.getByRole("button", { name: /^Alpha/ }).click();
  await expect(page.getByText(ALPHA[2])).toBeVisible();
  await expect(page.getByText(ALPHA_REWRITTEN[2])).toBeVisible();
  await expectAccessible(page);

  await page.getByRole("button", { name: messages.updates.update, exact: true }).click();
  await expect(page.getByText(messages.updates.upToDate(title))).toBeVisible();
  await expect(page.getByText(messages.updates.allUpToDate)).toBeVisible();

  // Alpha is new again, Delta arrived, and Beta left Search (UPD-11, UPD-16).
  await expect.poll(() => statusOf(page, "Alpha")).toBe(messages.search.status.new);
  expect(await statusOf(page, "Delta")).toBe(messages.search.status.new);
  await page.getByRole("button", { name: messages.nav.search }).click();
  // Words of Beta's explanation only: Alpha's new one mentions "beta".
  await page.getByLabel(messages.search.field).fill("second letter");
  await expect(page.getByText(messages.search.nothing)).toBeVisible();
  await page.getByLabel(messages.search.field).fill("");

  // The reset reaches the account, like a rating (SYNC-1).
  await expect
    .poll(async () => {
      const { data } = await admin
        .from("learning_events")
        .select("skill_id")
        .eq("kind", "reset")
        .like("skill_id", "%/alpha/recall");
      return (data ?? []).length;
    })
    .toBeGreaterThan(0);
});

test("UPD-17, UPD-16: a source that updates automatically gets the next version, and a removed item comes back with its progress", async ({
  page,
}) => {
  await open(page);
  await openSource(page);
  await page.getByRole("switch", { name: messages.source.autoUpdate }).click();
  await expect(page.getByRole("switch", { name: messages.source.autoUpdate })).toHaveAttribute(
    "aria-checked",
    "true",
  );

  await publish([ALPHA_REWRITTEN, BETA, GAMMA_FIXED, DELTA, EPSILON]);
  await makeDue();
  await open(page);
  await expect(page.getByRole("button", { name: messages.today.learn })).toBeVisible();
  await openSource(page);
  await expect(page.getByText(/^Updated .*: 2 new\.$/)).toBeVisible();
  await expect(page.getByText(messages.today.updates([title]))).toHaveCount(0);
  // Beta came back with the same ID: its progress is back (UPD-16).
  expect(await statusOf(page, "Beta")).not.toBe(messages.search.status.new);
});

test("SRC-20 to SRC-22, SRC-26: a paused source leaves Today until it resumes", async ({
  page,
}) => {
  await open(page);
  await openSource(page);
  await page.getByRole("button", { name: messages.source.pause }).click();
  await page.getByRole("button", { name: messages.source.pauseDialog.indefinitely }).click();
  await expect(page.getByText(messages.source.pausedUntil(new Date(), true))).toBeVisible();

  await page.getByRole("button", { name: messages.nav.today }).click();
  await expect(page.getByText(messages.today.allPaused)).toBeVisible();
  await expect(page.getByRole("button", { name: messages.today.learn })).toHaveCount(0);

  await openSource(page);
  await page.getByRole("button", { name: messages.source.resume }).click();
  await page.getByRole("button", { name: messages.nav.today }).click();
  await expect(page.getByRole("button", { name: messages.today.learn })).toBeVisible();
});

test("SRC-23, SRC-24: a removed source added again has its progress back", async ({ page }) => {
  await open(page);
  await openSource(page);
  await page.getByRole("button", { name: messages.source.remove }).click();
  await page
    .getByRole("alertdialog")
    .getByRole("button", { name: messages.source.removeDialog.confirm })
    .click();
  await expect(page.getByText(messages.sources.removed(title))).toBeVisible();
  await expect(page.getByRole("button", { name: new RegExp(title) })).toHaveCount(0);

  await page.getByRole("button", { name: messages.sources.addSource, exact: true }).click();
  await page.getByLabel(messages.addSource.feedAddress).fill(url);
  await page.getByRole("button", { name: messages.addSource.check }).click();
  await page.getByRole("button", { name: messages.preview.add, exact: true }).click();
  await expect(page.getByRole("button", { name: new RegExp(title) })).toBeVisible();
  expect(await statusOf(page, "Beta")).not.toBe(messages.search.status.new);
});
