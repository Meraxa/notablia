// The update check on the local stack: the local source function
// (infra/functions/sources/local.ts, port 3002) fetches a feed this test
// serves on localhost, conditionally, stores its new versions and accepts
// what needs no decision (docs/architecture/content-updates.md, UPD-2 to
// UPD-6, UPD-17). Its user is its own, so no other test's feeds are checked.
import { randomUUID } from "node:crypto";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { createClient } from "@aws-amplifygen3/backend-client-js";
import { revision } from "@notablia/feed";
import { expect, test } from "@playwright/test";
import { testUser } from "../client";

const BACKEND = "http://localhost:3001";
const SOURCES = "http://localhost:3002";
const PUBLISHABLE_KEY = "hpk_v1.local";

const admin = createClient(BACKEND, {
  awsCredentialsProvider: async () => ({ accessKeyId: "local", secretAccessKey: "local" }),
});

type Client = ReturnType<typeof createClient>;

const run = randomUUID();
let user: Client;
let token: string;
let server: Server;
let url: string;
let feedId: string;
let userId: string;
const revisions = new Set<string>();

/** What the served feed answers: a body with its ETag, or an HTTP status. */
let answer: { body: string; etag: string } | { status: number } = { status: 404 };
const ifNoneMatch: Array<string | undefined> = [];

async function feed(title: string, terms: string[]) {
  const items = [];
  for (const term of terms) {
    const item = {
      kind: "concept" as const,
      id: term,
      policy: "memorize",
      term,
      body: `${term} ${run}`,
    };
    const rev = await revision(item);
    revisions.add(rev);
    items.push({ ...item, revision: rev });
  }
  return JSON.stringify({ format: 1, source: { title, language: "en" }, items });
}

async function serve(title: string, terms: string[], etag: string) {
  answer = { body: await feed(title, terms), etag };
}

function call(path: "/check" | "/preview", body: unknown, auth = token) {
  return fetch(`${SOURCES}${path}`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      ...(auth ? { authorization: `Bearer ${auth}` } : {}),
    },
    body: JSON.stringify(body),
  });
}

/** Makes the feed due again, as an hour after its last fetch (UPD-2). */
async function makeDue() {
  const earlier = new Date(Date.now() - 2 * 3_600_000).toISOString();
  const { error } = await admin.from("feeds").update({ fetched_at: earlier }).eq("id", feedId);
  if (error) throw new Error(error.message);
}

/** Lets the user's next check run, as a minute after the last one (UPD-24). */
async function allowCheck() {
  const { error } = await admin.from("source_checks").delete().eq("owner_id", userId);
  if (error) throw new Error(error.message);
}

async function check() {
  await allowCheck();
  const response = await call("/check", {});
  expect(response.status).toBe(204);
}

async function state() {
  const [feedRow, subscription] = await Promise.all([
    admin
      .from("feeds")
      .select("newest_version_id, etag, fetch_error, failing_since")
      .eq("id", feedId)
      .single(),
    user
      .from("subscriptions")
      .select("accepted_version_id, auto_update, updated_new, updated_changed, updated_removed")
      .eq("feed_id", feedId)
      .single(),
  ]);
  if (feedRow.error) throw new Error(feedRow.error.message);
  if (subscription.error) throw new Error(subscription.error.message);
  return {
    feed: feedRow.data as {
      newest_version_id: string;
      etag: string | null;
      fetch_error: string | null;
      failing_since: string | null;
    },
    subscription: subscription.data as {
      accepted_version_id: string;
      auto_update: boolean;
      updated_new: number | null;
      updated_changed: number | null;
      updated_removed: number | null;
    },
  };
}

test.describe.configure({ mode: "serial" });

test.beforeAll(async () => {
  server = createServer((request, response) => {
    ifNoneMatch.push(request.headers["if-none-match"]);
    if ("status" in answer) {
      response.statusCode = answer.status;
      response.end();
    } else if (request.headers["if-none-match"] === answer.etag) {
      response.statusCode = 304;
      response.end();
    } else {
      response.setHeader("etag", answer.etag);
      response.end(answer.body);
    }
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  url = `http://localhost:${(server.address() as AddressInfo).port}/${run}/learn.json`;

  const { email, password } = testUser("E2E_CHECK");
  user = createClient(BACKEND, PUBLISHABLE_KEY, { auth: { authMode: "token" } });
  const signIn = await user.auth.signIn.email({ email, password });
  if (signIn.error) throw new Error(signIn.error.message);
  const issued = await user.auth.token();
  if (issued.error || !issued.data) throw new Error(issued.error?.message ?? "no token");
  token = issued.data.token;

  // Added as the app adds a source: a preview, then the subscription (SRC-9).
  await serve("Checked", ["alpha", "beta"], '"1"');
  const preview = await call("/preview", { url });
  expect(preview.status).toBe(200);
  const previewed = (await preview.json()) as { feedId: string; versionId: string };
  feedId = previewed.feedId;
  const subscribed = await user
    .from("subscriptions")
    .insert({ feed_id: previewed.feedId, accepted_version_id: previewed.versionId });
  if (subscribed.error) throw new Error(subscribed.error.message);
  const owner = await admin.from("subscriptions").select("owner_id").eq("feed_id", feedId).single();
  if (owner.error) throw new Error(owner.error.message);
  userId = (owner.data as { owner_id: string }).owner_id;
});

test.afterAll(async () => {
  await new Promise((resolve) => server?.close(resolve));
  if (feedId) {
    await admin.from("subscriptions").delete().eq("feed_id", feedId);
    await admin.from("feeds").delete().eq("id", feedId);
  }
  for (const rev of revisions) await admin.from("item_revisions").delete().eq("revision", rev);
});

test("UPD-3: a preview keeps the feed's ETag, and the next check sends it back", async () => {
  const before = await state();
  expect(before.feed).toMatchObject({ etag: '"1"', fetch_error: null });

  // Fetched by the preview a moment ago: not due, nothing is fetched.
  const fetches = ifNoneMatch.length;
  await check();
  expect(ifNoneMatch).toHaveLength(fetches);

  await makeDue();
  await check();
  expect(ifNoneMatch.at(-1)).toBe('"1"');
  const after = await state();
  expect(after.feed.newest_version_id).toBe(before.feed.newest_version_id);
});

test("UPD-3, UPD-7: a changed feed becomes the newest version, and waits for the user", async () => {
  const before = await state();
  await serve("Checked", ["alpha", "beta", "gamma"], '"2"');
  await makeDue();
  await check();
  const after = await state();
  expect(after.feed.newest_version_id).not.toBe(before.feed.newest_version_id);
  expect(after.feed.etag).toBe('"2"');
  expect(after.subscription.accepted_version_id).toBe(before.subscription.accepted_version_id);
});

test("UPD-17: a source that updates automatically gets the waiting version, with its counts", async () => {
  const switched = await user
    .from("subscriptions")
    .update({ auto_update: true })
    .eq("feed_id", feedId);
  expect(switched.error).toBeNull();
  // Already fetched: the check accepts the version an earlier check found.
  await check();
  const after = await state();
  expect(after.subscription).toMatchObject({
    accepted_version_id: after.feed.newest_version_id,
    updated_new: 1,
    updated_changed: 0,
    updated_removed: 0,
  });
});

test("UPD-6: a version with nothing to review is accepted without asking, and records no update", async () => {
  const off = await user.from("subscriptions").update({ auto_update: false }).eq("feed_id", feedId);
  expect(off.error).toBeNull();
  await serve("Checked, renamed", ["gamma", "alpha", "beta"], '"3"');
  await makeDue();
  await check();
  const after = await state();
  expect(after.feed.etag).toBe('"3"');
  expect(after.subscription).toMatchObject({
    accepted_version_id: after.feed.newest_version_id,
    // The last real update's counts stay.
    updated_new: 1,
  });
});

test("UPD-4: a failed fetch keeps the newest version and records why", async () => {
  const before = await state();
  answer = { status: 500 };
  await makeDue();
  await check();
  const after = await state();
  expect(after.feed.newest_version_id).toBe(before.feed.newest_version_id);
  expect(JSON.parse(after.feed.fetch_error ?? "null")).toEqual({
    error: "not-reachable",
    detail: "The server answered 500 Internal Server Error.",
  });
  expect(after.feed.failing_since).not.toBeNull();
});

test("UPD-24: a check within a minute of the last one is refused and fetches nothing", async () => {
  await check();
  await makeDue();
  const fetches = ifNoneMatch.length;
  const response = await call("/check", {});
  expect(response.status).toBe(429);
  expect(await response.json()).toEqual({ error: "rate-limited" });
  expect(ifNoneMatch).toHaveLength(fetches);
});

test("SRC-1: a check without a valid token is refused", async () => {
  const response = await call("/check", {}, "");
  expect(response.status).toBe(401);
});
