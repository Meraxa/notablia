// Hosted feeds: sources from files (docs/architecture/hosted-sources.md and
// data-model.md, DATA-3, DATA-7, DATA-9). Runs in Node against the local
// stack's Data API as service_role, as the owner, as another user and signed
// out: SQL can't stand in for a user, because it bypasses row level security.
// The owner is a user of its own, since HOST-4 counts every hosted feed it has.
import { createHash, randomUUID } from "node:crypto";
import { createClient } from "@aws-amplifygen3/backend-client-js";
import { READER } from "@notablia/feed";
import { expect, test } from "@playwright/test";
import { testUser } from "../client";

const BACKEND = "http://localhost:3001";
const PUBLISHABLE_KEY = "hpk_v1.local";

type Client = ReturnType<typeof createClient>;
type Stored = { feedId: string; versionId: string; revision: string };

/** service_role: the local stack accepts any SigV4 signature, as the source function's role is accepted deployed. */
const admin = createClient(BACKEND, {
  awsCredentialsProvider: async () => ({ accessKeyId: "local", secretAccessKey: "local" }),
});

const run = randomUUID();
const revisions: string[] = [];
const publicUrl = `https://public.example/${run}/learn.json`;

let owner: Client;
let ownerId: string;
let other: Client;
let otherId: string;

function must<T>(result: { data: T; error: { message: string } | null }): T {
  if (result.error) throw new Error(result.error.message);
  return result.data;
}

async function signedIn(user: "E2E_HOSTED" | "E2E_OTHER") {
  const { email, password } = testUser(user);
  const client = createClient(BACKEND, PUBLISHABLE_KEY, { auth: { authMode: "token" } });
  const { error } = await client.auth.signIn.email({ email, password });
  if (error) throw new Error(error.message);
  const id = (await client.auth.getSession()).data.session?.user.id;
  if (!id) throw new Error("no session");
  return { client, id };
}

/** store_feed_version's call for one item, as the source function makes it. */
function call(content: string, target: { url?: string; owner?: string; feed?: string }) {
  // Of the form FEED-6 gives revisions, since an event names one (SYNC-2).
  const revision = `sha256:${createHash("sha256").update(`${run}/${content}`).digest("hex")}`;
  revisions.push(revision);
  return {
    revision,
    request: admin.rpc("store_feed_version", {
      p_url: target.url ?? null,
      p_content_hash: `sha256:${run}:${content}`,
      p_reader: READER,
      p_format: 1,
      p_title: content,
      p_author: "Claude",
      p_homepage: null,
      p_language: "en",
      p_skipped_count: 0,
      p_items: [
        {
          item_id: "a",
          position: 0,
          revision,
          kind: "concept",
          content: { term: content, body: `About ${content}.` },
          policy: "memorize",
          url: null,
        },
      ],
      p_owner: target.owner ?? null,
      p_feed_id: target.feed ?? null,
    }),
  };
}

/** Stores a feed or a version of one; returns the feed's and the version's IDs. */
async function store(
  content: string,
  target: { url?: string; owner?: string; feed?: string },
): Promise<Stored> {
  const { revision, request } = call(content, target);
  const data = must(await request) as
    | Array<{ feed_id: string; version_id: string }>
    | { feed_id: string; version_id: string };
  const row = Array.isArray(data) ? data[0] : data;
  if (!row) throw new Error("store_feed_version returned no IDs");
  return { feedId: row.feed_id, versionId: row.version_id, revision };
}

/** A new hosted feed of the owner, as a file is stored (HOST-2). */
const storeFile = (content: string, ownedBy = ownerId) => store(content, { owner: ownedBy });

function subscribe(client: Client, stored: Stored) {
  return client
    .from("subscriptions")
    .insert({ feed_id: stored.feedId, accepted_version_id: stored.versionId });
}

async function exists(table: "feeds" | "feed_versions", value: string) {
  const rows = must(await admin.from(table).select("id").eq("id", value)) as unknown[];
  return rows.length > 0;
}

function event(skill: string, revision: string) {
  return {
    id: randomUUID(),
    kind: "review",
    skill_id: skill,
    revision,
    rating: 3,
    shown_at: "2026-12-18T10:00:00Z",
    answered_at: "2026-12-18T10:00:05Z",
    utc_offset: 60,
  };
}

/** The skills of the user's events, sorted: events answered at the same time have no fixed order (SYNC-3). */
async function eventsOf(client: Client) {
  const rows = must(await client.from("learning_events").select("skill_id")) as Array<{
    skill_id: string;
  }>;
  return rows.map((row) => row.skill_id).sort();
}

/**
 * Deletes the owner's events, subscriptions and feeds, and the feeds the tests
 * stored for the other user, who is shared with tests running in parallel.
 */
async function clean() {
  await admin.from("learning_events").delete().eq("owner_id", ownerId);
  await admin.from("subscriptions").delete().eq("owner_id", ownerId);
  await admin.from("feeds").delete().in("owner_id", [ownerId, otherId]);
}

test.describe.configure({ mode: "serial" });

test.beforeAll(async () => {
  [{ client: owner, id: ownerId }, { client: other, id: otherId }] = await Promise.all([
    signedIn("E2E_HOSTED"),
    signedIn("E2E_OTHER"),
  ]);
  await clean();
});

test.afterAll(async () => {
  await clean();
  await admin.from("feeds").delete().eq("url", publicUrl);
  for (const revision of revisions) {
    await admin.from("item_revisions").delete().eq("revision", revision);
  }
});

test("HOST-15: a file is stored as a feed with an owner and no address", async () => {
  const file = await storeFile("hosted");
  const feed = must(
    await admin
      .from("feeds")
      .select("url, owner_id, newest_version_id, fetched_at, etag")
      .eq("id", file.feedId)
      .single(),
  );
  expect(feed).toEqual({
    url: null,
    owner_id: ownerId,
    newest_version_id: file.versionId,
    fetched_at: null,
    etag: null,
  });

  // A feed has an address or an owner, never both, and never neither.
  for (const target of [{ url: `https://both.example/${run}`, owner: ownerId }, {}]) {
    const { error } = await call("refused", target).request;
    expect(error, JSON.stringify(target)).not.toBeNull();
  }
});

test("DATA-3, HOST-15: only its owner subscribes to a hosted feed, and only the owner reads it", async () => {
  const file = await storeFile("owned");
  const theirs = await subscribe(other, file);
  expect(theirs.error).not.toBeNull();
  // Not even service_role subscribes someone else to it.
  const forThem = await admin
    .from("subscriptions")
    .insert({ owner_id: otherId, feed_id: file.feedId, accepted_version_id: file.versionId });
  expect(forThem.error).not.toBeNull();

  expect((await subscribe(owner, file)).error).toBeNull();
  // DATA-2: the subscribed owner reads it; the other user still doesn't.
  const mine = await owner.from("feeds").select("id, url, owner_id").eq("id", file.feedId);
  expect(mine.data).toEqual([{ id: file.feedId, url: null, owner_id: ownerId }]);
  const items = await owner
    .from("feed_version_items")
    .select("item_id")
    .eq("version_id", file.versionId);
  expect(items.data).toEqual([{ item_id: "a" }]);
  expect((await other.from("feeds").select("id").eq("id", file.feedId)).data).toEqual([]);
  expect((await other.from("subscriptions").select("id").eq("feed_id", file.feedId)).data).toEqual(
    [],
  );
});

test("DATA-3, HOST-10: a hosted feed never updates automatically, but pauses", async () => {
  const file = await storeFile("no-auto-update");
  expect((await subscribe(owner, file)).error).toBeNull();
  const auto = await owner
    .from("subscriptions")
    .update({ auto_update: true })
    .eq("feed_id", file.feedId);
  expect(auto.error).not.toBeNull();
  const paused = await owner
    .from("subscriptions")
    .update({ paused_until: "infinity" })
    .eq("feed_id", file.feedId)
    .select("auto_update, paused_until");
  expect(paused.error).toBeNull();
  expect(paused.data).toEqual([{ auto_update: false, paused_until: "infinity" }]);

  // Inserted with it switched on, too.
  const another = await storeFile("no-auto-update-insert");
  const inserted = await owner.from("subscriptions").insert({
    feed_id: another.feedId,
    accepted_version_id: another.versionId,
    auto_update: true,
  });
  expect(inserted.error).not.toBeNull();
});

test("HOST-10: update checks don't fetch hosted feeds", async () => {
  const file = await storeFile("unchecked");
  expect((await subscribe(owner, file)).error).toBeNull();
  const site = await store("checked", { url: publicUrl });
  expect((await subscribe(owner, site)).error).toBeNull();
  // Fetched two hours ago, the feed with an address is due (UPD-2); the
  // hosted one, never fetched, would be too if checks fetched it.
  const twoHoursAgo = new Date(Date.now() - 2 * 3_600_000).toISOString();
  must(await admin.from("feeds").update({ fetched_at: twoHoursAgo }).eq("id", site.feedId));
  const due = must(
    await admin.rpc("feeds_to_check", { p_owner: ownerId, p_reader: READER, p_limit: 100 }),
  ) as Array<{ feed_id: string }>;
  const ids = due.map((row) => row.feed_id);
  expect(ids).toContain(site.feedId);
  expect(ids).not.toContain(file.feedId);
});

test("HOST-7, HOST-9: a newer file becomes the newest version, and replaces a waiting one at once", async () => {
  const first = await storeFile("course-v1");
  expect((await subscribe(owner, first)).error).toBeNull();

  const second = await store("course-v2", { owner: ownerId, feed: first.feedId });
  expect(second.feedId).toBe(first.feedId);
  expect(second.versionId).not.toBe(first.versionId);
  const third = await store("course-v3", { owner: ownerId, feed: first.feedId });
  const newest = must(
    await admin.from("feeds").select("newest_version_id").eq("id", first.feedId).single(),
  ) as { newest_version_id: string };
  expect(newest.newest_version_id).toBe(third.versionId);

  // Read just now, the replaced version is still deleted: only the accepted
  // and the newest version stay.
  must(await admin.rpc("delete_unused_feed_data"));
  expect(await exists("feed_versions", first.versionId)).toBe(true);
  expect(await exists("feed_versions", second.versionId)).toBe(false);
  expect(await exists("feed_versions", third.versionId)).toBe(true);

  // Once the newest is accepted, the old copy goes too.
  const accepted = await owner
    .from("subscriptions")
    .update({ accepted_version_id: third.versionId })
    .eq("feed_id", first.feedId);
  expect(accepted.error).toBeNull();
  must(await admin.rpc("delete_unused_feed_data"));
  expect(await exists("feed_versions", first.versionId)).toBe(false);
  expect(await exists("feed_versions", third.versionId)).toBe(true);
});

test("HOST-7: a new version goes only to a hosted feed of the same owner", async () => {
  const file = await storeFile("someone-elses", otherId);
  const { error } = await call("intruder", { owner: ownerId, feed: file.feedId }).request;
  expect(error).not.toBeNull();
  const site = await store("public-feed", { url: publicUrl });
  const onPublic = await call("intruder-public", { owner: ownerId, feed: site.feedId }).request;
  expect(onPublic.error).not.toBeNull();
});

test("DATA-7: a file that is never added is kept for a day, like any preview", async () => {
  const preview = await storeFile("never-added");
  must(await admin.rpc("delete_unused_feed_data"));
  expect(await exists("feeds", preview.feedId)).toBe(true);
  const dayAgo = new Date(Date.now() - 25 * 3_600_000).toISOString();
  must(await admin.from("feed_versions").update({ read_at: dayAgo }).eq("id", preview.versionId));
  must(await admin.rpc("delete_unused_feed_data"));
  expect(await exists("feed_versions", preview.versionId)).toBe(false);
  expect(await exists("feeds", preview.feedId)).toBe(false);
});

test("HOST-13, DATA-9: remove_hosted_source deletes the caller's subscription, feed and its events", async () => {
  const file = await storeFile("removed");
  const kept = await storeFile("kept");
  for (const stored of [file, kept]) expect((await subscribe(owner, stored)).error).toBeNull();
  const site = await store("public-kept", { url: publicUrl });
  const events = [
    event(`${file.feedId}/a/recall`, file.revision),
    event(`${kept.feedId}/a/recall`, kept.revision),
    event(`${site.feedId}/a/recall`, site.revision),
  ];
  const saved = await owner.rpc("save_learning_events", { p_events: events });
  expect(saved.data).toBe(3);

  // Not the other user's to remove, nor a public feed.
  expect(must(await other.rpc("remove_hosted_source", { p_feed: file.feedId }))).toBe(false);
  expect(must(await owner.rpc("remove_hosted_source", { p_feed: site.feedId }))).toBe(false);
  expect(await exists("feeds", file.feedId)).toBe(true);
  expect(await exists("feeds", site.feedId)).toBe(true);
  expect(await eventsOf(owner)).toHaveLength(3);

  expect(must(await owner.rpc("remove_hosted_source", { p_feed: file.feedId }))).toBe(true);
  expect(await exists("feeds", file.feedId)).toBe(false);
  expect(await exists("feed_versions", file.versionId)).toBe(false);
  expect((await owner.from("subscriptions").select("id").eq("feed_id", file.feedId)).data).toEqual(
    [],
  );
  expect(await eventsOf(owner)).toEqual(
    [`${kept.feedId}/a/recall`, `${site.feedId}/a/recall`].sort(),
  );
  expect(await exists("feeds", kept.feedId)).toBe(true);

  // Removed already, it removes nothing.
  expect(must(await owner.rpc("remove_hosted_source", { p_feed: file.feedId }))).toBe(false);
});

test("HOST-14, SYNC-2: events of a feed that no longer exists are skipped", async () => {
  const file = await storeFile("learned-offline");
  expect((await subscribe(owner, file)).error).toBeNull();
  expect(must(await owner.rpc("remove_hosted_source", { p_feed: file.feedId }))).toBe(true);
  const kept = await storeFile("still-here");
  const before = await eventsOf(owner);
  // A device that learned offline uploads afterwards, alongside an event it may keep.
  const saved = await owner.rpc("save_learning_events", {
    p_events: [
      event(`${file.feedId}/a/recall`, file.revision),
      event(`${kept.feedId}/a/recall`, kept.revision),
    ],
  });
  expect(saved.error).toBeNull();
  expect(saved.data).toBe(1);
  expect(await eventsOf(owner)).toEqual([...before, `${kept.feedId}/a/recall`].sort());
});

test("DATA-1, DATA-4: users can't store files, and signed out nobody removes one", async () => {
  const { error } = await owner.rpc("store_feed_version", {
    p_url: null,
    p_content_hash: `sha256:${run}:user`,
    p_reader: READER,
    p_format: 1,
    p_title: "User",
    p_author: null,
    p_homepage: null,
    p_language: "en",
    p_skipped_count: 0,
    p_items: [],
    p_owner: ownerId,
  });
  expect(error?.code).toBe("42501");
  const anon = createClient(BACKEND, PUBLISHABLE_KEY);
  const removed = await anon.rpc("remove_hosted_source", { p_feed: randomUUID() });
  expect(removed.error?.code).toBe("42501");
});

test("HOST-4: a user subscribes to at most 50 hosted feeds", async () => {
  await clean();
  const files = await Promise.all(
    Array.from({ length: 51 }, (_, index) => storeFile(`limit-${index}`)),
  );
  const fifty = files.slice(0, 50);
  const results = await Promise.all(fifty.map((file) => subscribe(owner, file)));
  expect(results.filter((result) => result.error)).toEqual([]);

  const last = files[50];
  if (!last) throw new Error("no 51st file");
  expect((await subscribe(owner, last)).error).not.toBeNull();
  // A feed with an address doesn't count.
  const site = await store("public-after-limit", { url: publicUrl });
  expect((await subscribe(owner, site)).error).toBeNull();

  // Removing one makes room again.
  const first = fifty[0];
  if (!first) throw new Error("no first file");
  expect(must(await owner.rpc("remove_hosted_source", { p_feed: first.feedId }))).toBe(true);
  expect((await subscribe(owner, last)).error).toBeNull();
});
