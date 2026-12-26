// The source function on the local stack: the local server (infra/functions/
// sources/local.ts, port 3002) checks the user's token, fetches a feed this
// test serves on localhost, and stores it through the Data API
// (docs/architecture/sources.md, data-model.md).
import { randomUUID } from "node:crypto";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { createClient } from "@aws-amplifygen3/backend-client-js";
import { revision } from "@notablia/feed";
import { expect, test } from "@playwright/test";

const BACKEND = "http://localhost:3001";
const SOURCES = "http://localhost:3002";
const PUBLISHABLE_KEY = "hpk_v1.local";

type Client = ReturnType<typeof createClient>;

const admin = createClient(BACKEND, {
  awsCredentialsProvider: async () => ({ accessKeyId: "local", secretAccessKey: "local" }),
});

async function signedIn(prefix: "E2E" | "E2E_OTHER") {
  const email = process.env[`${prefix}_EMAIL`];
  const password = process.env[`${prefix}_PASSWORD`];
  if (!email || !password) throw new Error("e2e/global-setup.ts didn't run");
  const client = createClient(BACKEND, PUBLISHABLE_KEY, { auth: { authMode: "token" } });
  const { error } = await client.auth.signIn.email({ email, password });
  if (error) throw new Error(error.message);
  return client;
}

async function tokenOf(client: Client): Promise<string> {
  const { data, error } = await client.auth.token();
  if (error || !data) throw new Error(error?.message ?? "no session");
  return data.token;
}

function preview(token: string | undefined, url: unknown) {
  return fetch(`${SOURCES}/preview`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify({ url }),
  });
}

// A feed with content unique to this run, so its rows can be told apart and
// removed afterwards.
const run = randomUUID();
let server: Server;
let base: string;
let feedJson: string;
const revisions: string[] = [];

test.describe.configure({ mode: "serial" });

test.beforeAll(async () => {
  const items = [];
  for (const [id, term] of [
    ["first", `First ${run}`],
    ["second", `Second ${run}`],
  ] as const) {
    const item = { kind: "concept" as const, id, policy: "memorize", term, body: "**Bold** body" };
    const rev = await revision(item);
    revisions.push(rev);
    items.push({ ...item, revision: rev });
  }
  // A lesson that practises the first concept (FEED-16), stored like any item.
  const lesson = {
    kind: "lesson" as const,
    id: "lessons/one",
    policy: "study",
    title: `Lesson ${run}`,
    steps: [
      { type: "text", body: "Read *this*.", "x-note": "not stored" },
      { type: "practice", item: "first" },
    ],
  };
  const lessonRevision = await revision(lesson);
  revisions.push(lessonRevision);
  items.push({ ...lesson, revision: lessonRevision });
  items.push({
    kind: "poster",
    id: "later",
    policy: "memorize",
    revision: `sha256:${"0".repeat(64)}`,
  });
  feedJson = JSON.stringify({
    format: 1,
    source: { title: `E2E feed ${run}`, language: "en", author: "E2E" },
    items,
  });
  server = createServer((req, res) => {
    if (req.url === "/learn.json") {
      res.setHeader("content-type", "application/json");
      res.end(feedJson);
    } else {
      res.statusCode = 404;
      res.end();
    }
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  base = `http://localhost:${(server.address() as AddressInfo).port}`;
});

test.afterAll(async () => {
  await new Promise((resolve) => server.close(resolve));
  const { data: feeds } = await admin.from("feeds").select("id").eq("url", `${base}/learn.json`);
  for (const { id } of (feeds ?? []) as Array<{ id: string }>) {
    await admin.from("subscriptions").delete().eq("feed_id", id);
    const { data: versions } = await admin.from("feed_versions").select("id").eq("feed_id", id);
    for (const version of (versions ?? []) as Array<{ id: string }>) {
      await admin.from("feed_version_items").delete().eq("version_id", version.id);
    }
    await admin.from("feed_versions").delete().eq("feed_id", id);
    await admin.from("feeds").delete().eq("id", id);
  }
  await admin.from("item_revisions").delete().in("revision", revisions);
});

test("SRC-1: the function answers only signed-in users", async () => {
  expect((await preview(undefined, `${base}/learn.json`)).status).toBe(401);
  expect((await preview("not-a-token", `${base}/learn.json`)).status).toBe(401);
});

test("SRC-6, SRC-8, KIND-3: a preview stores the version and describes it, lessons included", async () => {
  const user = await signedIn("E2E");
  const response = await preview(await tokenOf(user), `${base}/learn.json#section`);
  expect(response.status).toBe(200);
  const body = await response.json();
  expect(body).toMatchObject({
    url: `${base}/learn.json`,
    title: `E2E feed ${run}`,
    author: "E2E",
    itemCount: 3,
    policyCounts: { memorize: 2, study: 1 },
    skippedCount: 1,
    alreadySubscribed: false,
  });

  const { data: version } = await admin
    .from("feed_versions")
    .select("feed_id, item_count, skipped_count, title")
    .eq("id", body.versionId)
    .single();
  expect(version).toEqual({
    feed_id: body.feedId,
    item_count: 3,
    skipped_count: 1,
    title: `E2E feed ${run}`,
  });
  const { data: items } = await admin
    .from("feed_version_items")
    .select("item_id, position, revision, policy")
    .eq("version_id", body.versionId)
    .order("position");
  expect(items).toEqual([
    { item_id: "first", position: 0, revision: revisions[0], policy: "memorize" },
    { item_id: "second", position: 1, revision: revisions[1], policy: "memorize" },
    { item_id: "lessons/one", position: 2, revision: revisions[2], policy: "study" },
  ]);
  const { data: content } = await admin
    .from("item_revisions")
    .select("kind, content")
    .eq("revision", revisions[0] ?? "")
    .single();
  expect(content).toEqual({
    kind: "concept",
    content: { term: `First ${run}`, body: "**Bold** body" },
  });
  const { data: lesson } = await admin
    .from("item_revisions")
    .select("kind, content")
    .eq("revision", revisions[2] ?? "")
    .single();
  expect(lesson).toEqual({
    kind: "lesson",
    content: {
      title: `Lesson ${run}`,
      steps: [
        { type: "text", body: "Read *this*." },
        { type: "practice", item: "first" },
      ],
    },
  });
});

test("SRC-8: the same content previewed again is the same version", async () => {
  const user = await signedIn("E2E");
  const token = await tokenOf(user);
  const first = await (await preview(token, `${base}/learn.json`)).json();
  const second = await (await preview(token, `${base}/learn.json`)).json();
  expect(second.versionId).toBe(first.versionId);
  const { data } = await admin.from("feed_versions").select("id").eq("feed_id", first.feedId);
  expect(data).toHaveLength(1);
});

test("SRC-14: a preview says when the user already has the source", async () => {
  const user = await signedIn("E2E");
  const token = await tokenOf(user);
  const first = await (await preview(token, `${base}/learn.json`)).json();
  const { error } = await user
    .from("subscriptions")
    .insert({ feed_id: first.feedId, accepted_version_id: first.versionId });
  expect(error).toBeNull();
  const again = await (await preview(token, `${base}/learn.json`)).json();
  expect(again.alreadySubscribed).toBe(true);
});

test("SRC-3, SRC-13: an unreachable or private address is named as the reason", async () => {
  const user = await signedIn("E2E");
  const token = await tokenOf(user);
  const missing = await preview(token, `${base}/missing.json`);
  expect(missing.status).toBe(422);
  expect(await missing.json()).toEqual({
    error: "not-reachable",
    detail: "The server answered 404 Not Found.",
  });
  const internal = await preview(token, "https://10.0.0.1/learn.json");
  expect(await internal.json()).toEqual({
    error: "not-reachable",
    detail: "The address isn't public.",
  });
});

test("SRC-5: the 31st preview in an hour is refused", async () => {
  // The other user, so this file's other previews don't count.
  const user = await signedIn("E2E_OTHER");
  const token = await tokenOf(user);
  for (let i = 0; i < 30; i++) {
    expect((await preview(token, `${base}/missing.json`)).status).toBe(422);
  }
  const refused = await preview(token, `${base}/learn.json`);
  expect(refused.status).toBe(429);
  expect(await refused.json()).toEqual({ error: "rate-limited" });
});
