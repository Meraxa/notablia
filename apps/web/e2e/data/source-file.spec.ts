// A file through the source function on the local stack: the local server
// (infra/functions/sources/local.ts, port 3002) checks the user's token,
// decompresses and checks the file, and stores it through the Data API
// (docs/architecture/hosted-sources.md, "The source function"). The user is
// one of its own, since HOST-4 and HOST-5 look at every source from a file it has.
import { randomUUID } from "node:crypto";
import { gzipSync } from "node:zlib";
import { createClient } from "@aws-amplifygen3/backend-client-js";
import { expect, test } from "@playwright/test";
import { testUser } from "../client";

const BACKEND = "http://localhost:3001";
const SOURCES = "http://localhost:3002";
const PUBLISHABLE_KEY = "hpk_v1.local";

type Client = ReturnType<typeof createClient>;

const admin = createClient(BACKEND, {
  awsCredentialsProvider: async () => ({ accessKeyId: "local", secretAccessKey: "local" }),
});

const run = randomUUID();
let user: Client;
let userId: string;
let token: string;

/** A course an agent wrote, without revisions (HOST-3). */
function course(terms: string[], description = "A course.") {
  return {
    format: 1,
    source: { title: `Hokusai ${run}`, author: "Claude", language: "en", description },
    items: terms.map((term) => ({
      id: term.toLowerCase(),
      kind: "concept",
      policy: "memorize",
      term: `${term} ${run}`,
      body: `About ${term}.`,
    })),
  };
}

function send(json: unknown, feed?: string) {
  return fetch(`${SOURCES}/file${feed ? `?feed=${feed}` : ""}`, {
    method: "POST",
    headers: { authorization: `Bearer ${token}`, "content-type": "application/gzip" },
    body: gzipSync(JSON.stringify(json)),
  });
}

async function newest(feedId: string) {
  const { data } = await admin.from("feeds").select("newest_version_id").eq("id", feedId).single();
  return (data as { newest_version_id: string }).newest_version_id;
}

async function accepted(feedId: string) {
  const { data } = await user
    .from("subscriptions")
    .select("accepted_version_id")
    .eq("feed_id", feedId)
    .single();
  return (data as { accepted_version_id: string }).accepted_version_id;
}

async function clean() {
  await admin.from("subscriptions").delete().eq("owner_id", userId);
  await admin.from("feeds").delete().eq("owner_id", userId);
}

test.describe.configure({ mode: "serial" });

test.beforeAll(async () => {
  const { email, password } = testUser("E2E_FILE");
  user = createClient(BACKEND, PUBLISHABLE_KEY, { auth: { authMode: "token" } });
  const { error } = await user.auth.signIn.email({ email, password });
  if (error) throw new Error(error.message);
  const session = (await user.auth.getSession()).data.session;
  if (!session) throw new Error("no session");
  userId = session.user.id;
  const issued = await user.auth.token();
  if (issued.error || !issued.data) throw new Error("no token");
  token = issued.data.token;
  await clean();
});

test.afterAll(clean);

test("HOST-2, HOST-3, HOST-5: a file becomes a source of its own, and the same file shows it again", async () => {
  const response = await send(course(["Edo", "Ukiyo-e"]));
  expect(response.status).toBe(200);
  const preview = await response.json();
  expect(preview).toMatchObject({
    url: null,
    title: `Hokusai ${run}`,
    author: "Claude",
    itemCount: 2,
    policyCounts: { memorize: 2 },
    alreadySubscribed: false,
  });
  const { data: feed } = await admin
    .from("feeds")
    .select("url, owner_id")
    .eq("id", preview.feedId)
    .single();
  expect(feed).toEqual({ url: null, owner_id: userId });

  const added = await user
    .from("subscriptions")
    .insert({ feed_id: preview.feedId, accepted_version_id: preview.versionId });
  expect(added.error).toBeNull();

  const again = await (await send(course(["Edo", "Ukiyo-e"]))).json();
  expect(again).toMatchObject({
    feedId: preview.feedId,
    versionId: preview.versionId,
    alreadySubscribed: true,
  });
  const { data: feeds } = await admin.from("feeds").select("id").eq("owner_id", userId);
  expect(feeds).toHaveLength(1);
});

test("HOST-7 to HOST-9: a newer file waits for the user, a silent one is accepted at once", async () => {
  const { data } = await user.from("subscriptions").select("feed_id").single();
  const feedId = (data as { feed_id: string }).feed_id;
  const before = await accepted(feedId);

  const changed = await (await send(course(["Edo", "Ukiyo-e", "Fuji"]), feedId)).json();
  expect(changed).toMatchObject({ feedId, itemCount: 3, accepted: false });
  expect(await newest(feedId)).toBe(changed.versionId);
  expect(await accepted(feedId)).toBe(before);

  // A newer file replaces the waiting one at once (HOST-9).
  const replaced = await (await send(course(["Edo", "Ukiyo-e", "Fuji", "Obuse"]), feedId)).json();
  expect(replaced.accepted).toBe(false);
  const { data: versions } = await admin.from("feed_versions").select("id").eq("feed_id", feedId);
  expect((versions as Array<{ id: string }>).map((v) => v.id).sort()).toEqual(
    [before, replaced.versionId].sort(),
  );

  // Only the description changed from the accepted copy: accepted at once.
  const silent = await (await send(course(["Edo", "Ukiyo-e"], "Now described."), feedId)).json();
  expect(silent).toMatchObject({ feedId, accepted: true, description: "Now described." });
  expect(await accepted(feedId)).toBe(silent.versionId);
});

test("FEED-3, DATA-11: a file near both limits, 10,000 items and 5 MB, is stored whole", async () => {
  const file = {
    format: 1,
    source: { title: `Words ${run}`, language: "en" },
    items: Array.from({ length: 10_000 }, (_, i) => ({
      id: `w${i}`,
      kind: "vocab",
      policy: "memorize",
      word: `word ${i} ${run}`,
      translation: `"W\u00f6rtchen" ${i} \u{1f3b2}`,
      language: "en",
      translationLanguage: "de",
      note: "\u00fc".repeat(140),
    })),
  };
  const size = Buffer.byteLength(JSON.stringify(file));
  expect(size).toBeGreaterThan(4.5 * 1024 * 1024);
  expect(size).toBeLessThan(5 * 1024 * 1024);

  const response = await send(file);
  expect(response.status).toBe(200);
  const preview = await response.json();
  expect(preview).toMatchObject({ itemCount: 10_000, title: `Words ${run}` });

  const { data } = await admin
    .from("feed_version_items")
    .select("item_id, item_revisions(content)")
    .eq("version_id", preview.versionId)
    .eq("position", 9_999)
    .single();
  const {
    id: _id,
    kind: _kind,
    policy: _policy,
    ...content
  } = file.items[9_999] as {
    id: string;
    kind: string;
    policy: string;
  };
  expect(data).toEqual({ item_id: "w9999", item_revisions: { content } });
  const { count } = await admin
    .from("feed_version_items")
    .select("item_id", { count: "exact", head: true })
    .eq("version_id", preview.versionId);
  expect(count).toBe(10_000);
});

test("HOST-2, HOST-7: errors come back with their codes", async () => {
  const invalid = course(["Edo"]);
  delete (invalid.items[0] as Record<string, unknown>).term;
  const cases: Array<[Response, number, unknown]> = [
    [await send({ title: "Not a feed" }), 422, { error: "not-a-feed" }],
    [await send(invalid), 422, { error: "invalid", detail: "items[0].term is missing." }],
    [await send(course(["Edo"]), randomUUID()), 404, { error: "not-found" }],
  ];
  for (const [response, status, body] of cases) {
    expect(response.status).toBe(status);
    expect(await response.json()).toEqual(body);
  }
  const plain = await fetch(`${SOURCES}/file`, {
    method: "POST",
    headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
    body: JSON.stringify(course(["Edo"])),
  });
  expect(plain.status).toBe(422);
});
