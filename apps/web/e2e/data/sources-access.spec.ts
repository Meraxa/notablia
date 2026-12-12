// Who can read and write the sources tables (docs/architecture/data-model.md).
// Runs in Node against the local stack's Data API, as service_role, as two
// users and signed out: SQL can't stand in for a user, because it bypasses
// row level security.
import { randomUUID } from "node:crypto";
import { createClient } from "@aws-amplifygen3/backend-client-js";
import { expect, test } from "@playwright/test";

const BACKEND = "http://localhost:3001";
const PUBLISHABLE_KEY = "hpk_v1.local";
const TABLES = [
  "feeds",
  "feed_versions",
  "item_revisions",
  "feed_version_items",
  "subscriptions",
] as const;

type Client = ReturnType<typeof createClient>;

/** service_role: the local stack accepts any SigV4 signature, as the source function's role is accepted deployed. */
function serviceRole(): Client {
  return createClient(BACKEND, {
    awsCredentialsProvider: async () => ({ accessKeyId: "local", secretAccessKey: "local" }),
  });
}

async function signedIn(prefix: "E2E" | "E2E_OTHER"): Promise<Client> {
  const email = process.env[`${prefix}_EMAIL`];
  const password = process.env[`${prefix}_PASSWORD`];
  if (!email || !password) throw new Error("e2e/global-setup.ts didn't run");
  const client = createClient(BACKEND, PUBLISHABLE_KEY, { auth: { authMode: "token" } });
  const { error } = await client.auth.signIn.email({ email, password });
  if (error) throw new Error(error.message);
  return client;
}

/** A feed with one version and one item, written as the source function writes it. */
async function storeFeed(admin: Client, name: string) {
  const run = randomUUID();
  const feed = await admin
    .from("feeds")
    .insert({ url: `https://${name}.example/${run}/learn.json` })
    .select()
    .single();
  if (feed.error) throw new Error(feed.error.message);
  const version = await admin
    .from("feed_versions")
    .insert({
      feed_id: feed.data.id,
      content_hash: `sha256:${run}`,
      reader: 1,
      format: 1,
      title: name,
      language: "en",
      item_count: 1,
      skipped_count: 0,
    })
    .select()
    .single();
  if (version.error) throw new Error(version.error.message);
  const revision = `sha256:${randomUUID().replaceAll("-", "")}${name}`;
  const stored = await admin
    .from("item_revisions")
    .insert({ revision, kind: "concept", content: { term: name, body: `About ${name}.` } });
  if (stored.error) throw new Error(stored.error.message);
  const item = await admin.from("feed_version_items").insert({
    version_id: version.data.id,
    item_id: `${name}-item`,
    position: 0,
    revision,
    policy: "memorize",
  });
  if (item.error) throw new Error(item.error.message);
  return { feedId: feed.data.id as string, versionId: version.data.id as string, revision };
}

type StoredFeed = Awaited<ReturnType<typeof storeFeed>>;

let admin: Client;
let owner: Client;
let other: Client;
let anon: Client;
let subscribed: StoredFeed;
let unsubscribed: StoredFeed;
let mixed: StoredFeed;

test.describe.configure({ mode: "serial" });

test.beforeAll(async () => {
  admin = serviceRole();
  [owner, other] = await Promise.all([signedIn("E2E"), signedIn("E2E_OTHER")]);
  anon = createClient(BACKEND, PUBLISHABLE_KEY);
  subscribed = await storeFeed(admin, "subscribed");
  unsubscribed = await storeFeed(admin, "unsubscribed");
  mixed = await storeFeed(admin, "mixed");
});

test.afterAll(async () => {
  // Each test row by its key. Deleting a feed deletes its versions and items.
  for (const stored of [subscribed, unsubscribed, mixed]) {
    if (!stored) continue;
    await admin.from("subscriptions").delete().eq("feed_id", stored.feedId);
    await admin.from("feeds").delete().eq("id", stored.feedId);
    await admin.from("item_revisions").delete().eq("revision", stored.revision);
  }
});

test("DATA-3: a user subscribes to a feed's version as themselves", async () => {
  const { data, error } = await owner
    .from("subscriptions")
    .insert({ feed_id: subscribed.feedId, accepted_version_id: subscribed.versionId })
    .select()
    .single();
  expect(error).toBeNull();
  const session = await owner.auth.getSession();
  expect(data?.owner_id).toBe(session.data.session?.user.id);
});

// The gateway answers every refused write with WRITE_CONFLICT, whatever the
// cause, so each refusal is paired with a write that succeeds.
test("DATA-3: a user subscribes to a feed once", async () => {
  const { error } = await owner
    .from("subscriptions")
    .insert({ feed_id: subscribed.feedId, accepted_version_id: subscribed.versionId });
  expect(error?.code).toBe("WRITE_CONFLICT");
  const rows = await owner.from("subscriptions").select("id").eq("feed_id", subscribed.feedId);
  expect(rows.data).toHaveLength(1);
});

test("DATA-3: the accepted version belongs to the subscribed feed", async () => {
  const wrong = await owner
    .from("subscriptions")
    .insert({ feed_id: mixed.feedId, accepted_version_id: unsubscribed.versionId });
  expect(wrong.error?.code).toBe("WRITE_CONFLICT");
  const right = await owner
    .from("subscriptions")
    .insert({ feed_id: mixed.feedId, accepted_version_id: mixed.versionId });
  expect(right.error).toBeNull();
});

test("DATA-3: a user can't subscribe in someone else's name", async () => {
  const ownerId = (await owner.auth.getSession()).data.session?.user.id;
  const { error } = await other.from("subscriptions").insert({
    owner_id: ownerId,
    feed_id: unsubscribed.feedId,
    accepted_version_id: unsubscribed.versionId,
  });
  expect(error?.code).toBe("42501");
});

test("DATA-3: a user reads only their own subscriptions", async () => {
  const own = await owner.from("subscriptions").select("feed_id").eq("feed_id", subscribed.feedId);
  expect(own.data).toHaveLength(1);
  const others = await other
    .from("subscriptions")
    .select("feed_id")
    .eq("feed_id", subscribed.feedId);
  expect(others.data).toEqual([]);
});

test("DATA-2: a subscriber reads the feed, its versions, items and revisions", async () => {
  const feed = await owner.from("feeds").select("id").eq("id", subscribed.feedId);
  expect(feed.data).toHaveLength(1);
  const versions = await owner.from("feed_versions").select("id").eq("feed_id", subscribed.feedId);
  expect(versions.data).toHaveLength(1);
  const items = await owner
    .from("feed_version_items")
    .select("item_id")
    .eq("version_id", subscribed.versionId);
  expect(items.data).toEqual([{ item_id: "subscribed-item" }]);
  const revisions = await owner
    .from("item_revisions")
    .select("content")
    .eq("revision", subscribed.revision);
  expect(revisions.data).toEqual([{ content: { term: "subscribed", body: "About subscribed." } }]);
});

test("DATA-2: nobody reads a feed they aren't subscribed to", async () => {
  for (const [who, client, stored] of [
    ["the subscriber, another feed", owner, unsubscribed],
    ["another user", other, subscribed],
  ] as const) {
    const feed = await client.from("feeds").select("id").eq("id", stored.feedId);
    expect(feed.data, who).toEqual([]);
    const versions = await client.from("feed_versions").select("id").eq("feed_id", stored.feedId);
    expect(versions.data, who).toEqual([]);
    const items = await client
      .from("feed_version_items")
      .select("item_id")
      .eq("version_id", stored.versionId);
    expect(items.data, who).toEqual([]);
    const revisions = await client
      .from("item_revisions")
      .select("revision")
      .eq("revision", stored.revision);
    expect(revisions.data, who).toEqual([]);
  }
});

test("DATA-1: users write none of the shared tables", async () => {
  const inserts: Record<string, Record<string, unknown>> = {
    feeds: { url: `https://user.example/${randomUUID()}` },
    feed_versions: {
      feed_id: subscribed.feedId,
      content_hash: "sha256:user",
      reader: 1,
      format: 1,
      title: "User",
      language: "en",
      item_count: 0,
      skipped_count: 0,
    },
    item_revisions: { revision: `sha256:user-${randomUUID()}`, kind: "concept", content: {} },
    feed_version_items: {
      version_id: subscribed.versionId,
      item_id: "user-item",
      position: 1,
      revision: subscribed.revision,
      policy: "memorize",
    },
  };
  for (const [table, row] of Object.entries(inserts)) {
    const insert = await owner.from(table).insert(row);
    expect(insert.error?.code, `insert into ${table}`).toBe("42501");
  }
  const update = await owner
    .from("feeds")
    .update({ url: "https://changed.example/" })
    .eq("id", subscribed.feedId);
  expect(update.error?.code, "update feeds").toBe("42501");
  const remove = await owner.from("feed_versions").delete().eq("id", subscribed.versionId);
  expect(remove.error?.code, "delete from feed_versions").toBe("42501");
});

/** A second version of a stored feed, as a check stores it. */
async function storeVersion(stored: StoredFeed) {
  const version = await admin
    .from("feed_versions")
    .insert({
      feed_id: stored.feedId,
      content_hash: `sha256:${randomUUID()}`,
      reader: 1,
      format: 1,
      title: "Newer",
      language: "en",
      item_count: 0,
      skipped_count: 0,
    })
    .select()
    .single();
  if (version.error) throw new Error(version.error.message);
  return version.data.id as string;
}

async function ownSubscription(client: Client, feedId: string) {
  const { data, error } = await client
    .from("subscriptions")
    .select("accepted_version_id, auto_update, paused_until, updated_at, updated_new")
    .eq("feed_id", feedId)
    .single();
  if (error) throw new Error(error.message);
  return data;
}

test("DATA-3: a user accepts a newer version, and only if the copy is still the one they saw", async () => {
  const newer = await storeVersion(subscribed);
  // UPD-12: the update names the copy it compared; a stale one changes nothing.
  const stale = await owner
    .from("subscriptions")
    .update({ accepted_version_id: newer })
    .eq("feed_id", subscribed.feedId)
    .eq("accepted_version_id", newer)
    .select();
  expect(stale.data).toEqual([]);
  const accepted = await owner
    .from("subscriptions")
    .update({
      accepted_version_id: newer,
      updated_at: new Date().toISOString(),
      updated_new: 3,
      updated_changed: 2,
      updated_removed: 1,
    })
    .eq("feed_id", subscribed.feedId)
    .eq("accepted_version_id", subscribed.versionId)
    .select();
  expect(accepted.error).toBeNull();
  expect(accepted.data).toHaveLength(1);
  expect(await ownSubscription(owner, subscribed.feedId)).toMatchObject({
    accepted_version_id: newer,
    updated_new: 3,
  });
});

test("DATA-3: the accepted version stays a version of the subscribed feed", async () => {
  const wrong = await owner
    .from("subscriptions")
    .update({ accepted_version_id: unsubscribed.versionId })
    .eq("feed_id", subscribed.feedId);
  expect(wrong.error?.code).toBe("WRITE_CONFLICT");
  const right = await owner
    .from("subscriptions")
    .update({ accepted_version_id: subscribed.versionId })
    .eq("feed_id", subscribed.feedId);
  expect(right.error).toBeNull();
});

test("DATA-3: a user switches Update automatically and pauses their own subscription", async () => {
  const until = "2026-12-19T12:00:00.000Z";
  const paused = await owner
    .from("subscriptions")
    .update({ auto_update: true, paused_until: until })
    .eq("feed_id", subscribed.feedId);
  expect(paused.error).toBeNull();
  expect(await ownSubscription(owner, subscribed.feedId)).toMatchObject({ auto_update: true });
  // SRC-20: until the user resumes.
  const open = await owner
    .from("subscriptions")
    .update({ paused_until: "infinity" })
    .eq("feed_id", subscribed.feedId);
  expect(open.error).toBeNull();
  expect((await ownSubscription(owner, subscribed.feedId)).paused_until).toBe("infinity");
  const resumed = await owner
    .from("subscriptions")
    .update({ auto_update: false, paused_until: null })
    .eq("feed_id", subscribed.feedId);
  expect(resumed.error).toBeNull();
  expect(await ownSubscription(owner, subscribed.feedId)).toMatchObject({
    auto_update: false,
    paused_until: null,
  });
});

test("DATA-3: the last update has its date and all its counts, or nothing", async () => {
  // A check that fails on an update comes back as check_violation.
  const partial = await owner
    .from("subscriptions")
    .update({ updated_at: new Date().toISOString(), updated_new: 1, updated_changed: null })
    .eq("feed_id", subscribed.feedId);
  expect(partial.error?.code).toBe("23514");
  const negative = await owner
    .from("subscriptions")
    .update({ updated_new: -1, updated_changed: 0, updated_removed: 0 })
    .eq("feed_id", subscribed.feedId);
  expect(negative.error?.code).toBe("23514");
  const whole = await owner
    .from("subscriptions")
    .update({
      updated_at: new Date().toISOString(),
      updated_new: 0,
      updated_changed: 1,
      updated_removed: 0,
    })
    .eq("feed_id", subscribed.feedId);
  expect(whole.error).toBeNull();
});

test("DATA-3: a subscription never moves to another feed or user", async () => {
  const ownerId = (await owner.auth.getSession()).data.session?.user.id;
  const otherId = (await other.auth.getSession()).data.session?.user.id;
  const feed = await owner
    .from("subscriptions")
    .update({ feed_id: unsubscribed.feedId })
    .eq("feed_id", subscribed.feedId);
  expect(feed.error?.code).toBe("42501");
  const user = await owner
    .from("subscriptions")
    .update({ owner_id: otherId })
    .eq("owner_id", ownerId);
  expect(user.error?.code).toBe("42501");
});

test("DATA-3: a user changes and deletes only their own subscriptions", async () => {
  const theirs = await other
    .from("subscriptions")
    .insert({ feed_id: unsubscribed.feedId, accepted_version_id: unsubscribed.versionId });
  expect(theirs.error).toBeNull();

  // Someone else's rows aren't visible to the owner, so nothing is changed or deleted.
  const update = await owner
    .from("subscriptions")
    .update({ paused_until: "infinity" })
    .eq("feed_id", unsubscribed.feedId)
    .select();
  expect(update.data ?? []).toEqual([]);
  const remove = await owner
    .from("subscriptions")
    .delete()
    .eq("feed_id", unsubscribed.feedId)
    .select();
  expect(remove.data ?? []).toEqual([]);
  expect(await ownSubscription(other, unsubscribed.feedId)).toMatchObject({ paused_until: null });

  // SRC-23: removing a source deletes the user's own subscription.
  const removed = await owner.from("subscriptions").delete().eq("feed_id", mixed.feedId).select();
  expect(removed.error).toBeNull();
  expect(removed.data).toHaveLength(1);
  const left = await owner.from("subscriptions").select("feed_id").eq("feed_id", mixed.feedId);
  expect(left.data).toEqual([]);
});

test("DATA-4: signed out, nothing can be read or written", async () => {
  for (const table of TABLES) {
    const read = await anon.from(table).select();
    expect(read.error?.code, `read ${table}`).toBe("42501");
    const write = await anon.from(table).insert({});
    expect(write.error?.code, `insert into ${table}`).toBe("42501");
  }
});
