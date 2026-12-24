// The update check's database functions and what the backend keeps
// (docs/architecture/data-model.md, "Functions", and content-updates.md,
// UPD-2 to UPD-4, DATA-7). Runs in Node against the local stack's Data API as
// service_role, the only role that executes the functions (DATA-1), with a
// user of its own whose subscriptions and events no other test touches.
import { createHash, randomUUID } from "node:crypto";
import { createClient } from "@aws-amplifygen3/backend-client-js";
import { READER } from "@notablia/feed";
import { expect, test } from "@playwright/test";
import { testUser } from "../client";

const BACKEND = "http://localhost:3001";
const PUBLISHABLE_KEY = "hpk_v1.local";

/** service_role: the local stack accepts any SigV4 signature, as the source function's role is accepted deployed. */
const admin = createClient(BACKEND, {
  awsCredentialsProvider: async () => ({ accessKeyId: "local", secretAccessKey: "local" }),
});

type Client = ReturnType<typeof createClient>;

let user: Client;
let userId: string;
const run = randomUUID();
const urls: string[] = [];
const revisions: string[] = [];

function must<T>(result: { data: T; error: { message: string } | null }): T {
  if (result.error) throw new Error(result.error.message);
  return result.data;
}

/** Stores a version of a feed as the source function does; returns the feed's and version's IDs. */
async function store(name: string, hash: string, options: { etag?: string; reader?: number } = {}) {
  const url = `https://${name}.example/${run}/learn.json`;
  if (!urls.includes(url)) urls.push(url);
  // Of the form FEED-6 gives revisions, since an event names one (SYNC-2).
  const revision = `sha256:${createHash("sha256").update(`${run}/${name}/${hash}`).digest("hex")}`;
  revisions.push(revision);
  const rows = must(
    await admin.rpc("store_feed_version", {
      p_url: url,
      p_content_hash: `sha256:${name}:${hash}`,
      p_reader: options.reader ?? READER,
      p_format: 1,
      p_title: name,
      p_author: null,
      p_homepage: null,
      p_language: "en",
      p_skipped_count: 0,
      p_items: [
        {
          item_id: "a",
          position: 0,
          revision,
          kind: "concept",
          content: { term: name, body: hash },
          policy: "memorize",
          url: null,
        },
      ],
      p_etag: options.etag ?? null,
      p_last_modified: options.etag ? "Sat, 12 Dec 2026 07:00:00 GMT" : null,
    }),
  ) as Array<{ feed_id: string; version_id: string }> | { feed_id: string; version_id: string };
  const row = Array.isArray(rows) ? rows[0] : rows;
  if (!row) throw new Error("store_feed_version returned no IDs");
  return { feedId: row.feed_id, versionId: row.version_id, revision };
}

async function feed(feedId: string) {
  return must(
    await admin
      .from("feeds")
      .select("newest_version_id, etag, last_modified, fetched_at, fetch_error, failing_since")
      .eq("id", feedId)
      .single(),
  ) as {
    newest_version_id: string | null;
    etag: string | null;
    last_modified: string | null;
    fetched_at: string | null;
    fetch_error: string | null;
    failing_since: string | null;
  };
}

async function subscribe(feedId: string, versionId: string) {
  must(
    await admin
      .from("subscriptions")
      .insert({ owner_id: userId, feed_id: feedId, accepted_version_id: versionId }),
  );
}

/** Moves a version's last read back by hours, as if time had passed. */
async function readAgo(versionId: string, hours: number) {
  const at = new Date(Date.now() - hours * 3_600_000).toISOString();
  must(await admin.from("feed_versions").update({ read_at: at }).eq("id", versionId));
}

async function fetchedAgo(feedId: string, minutes: number) {
  const at = new Date(Date.now() - minutes * 60_000).toISOString();
  must(await admin.from("feeds").update({ fetched_at: at }).eq("id", feedId));
}

async function toCheck(limit = 100, reader = READER) {
  const rows = must(
    await admin.rpc("feeds_to_check", { p_owner: userId, p_reader: reader, p_limit: limit }),
  ) as Array<{ feed_id: string; url: string; etag: string | null; last_modified: string | null }>;
  return rows ?? [];
}

async function exists(
  table: "feeds" | "feed_versions" | "item_revisions",
  column: string,
  value: string,
) {
  const rows = must(await admin.from(table).select(column).eq(column, value)) as unknown[];
  return rows.length > 0;
}

// Every preview and check deletes what DATA-7 no longer keeps, also while
// these tests run. Versions they move back in time stay within the day,
// except in the DATA-7 tests, which expect the same outcome either way.
test.describe.configure({ mode: "serial" });

test.beforeAll(async () => {
  const { email, password } = testUser("E2E_UPDATES");
  user = createClient(BACKEND, PUBLISHABLE_KEY, { auth: { authMode: "token" } });
  const { error } = await user.auth.signIn.email({ email, password });
  if (error) throw new Error(error.message);
  const id = (await user.auth.getSession()).data.session?.user.id;
  if (!id) throw new Error("no session");
  userId = id;
});

test.afterAll(async () => {
  await admin.from("subscriptions").delete().eq("owner_id", userId);
  await admin.from("learning_events").delete().eq("owner_id", userId);
  for (const url of urls) await admin.from("feeds").delete().eq("url", url);
  for (const revision of revisions)
    await admin.from("item_revisions").delete().eq("revision", revision);
});

test("UPD-3: storing a version makes it the newest, with the fetch's validators", async () => {
  const first = await store("newest", "1", { etag: '"v1"' });
  expect(await feed(first.feedId)).toMatchObject({
    newest_version_id: first.versionId,
    etag: '"v1"',
    last_modified: "Sat, 12 Dec 2026 07:00:00 GMT",
    fetch_error: null,
  });
  const second = await store("newest", "2");
  expect(await feed(first.feedId)).toMatchObject({
    newest_version_id: second.versionId,
    etag: null,
    last_modified: null,
  });
  // The same content again is the same version, read again and newest again.
  await readAgo(first.versionId, 2);
  const again = await store("newest", "1");
  expect(again.versionId).toBe(first.versionId);
  expect((await feed(first.feedId)).newest_version_id).toBe(first.versionId);
  const read = must(
    await admin.from("feed_versions").select("read_at").eq("id", first.versionId).single(),
  ) as { read_at: string };
  expect(Date.now() - Date.parse(read.read_at)).toBeLessThan(60_000);
});

test("UPD-4: failures are recorded from their start, and the next good fetch clears them", async () => {
  const stored = await store("failing", "1");
  must(
    await admin.rpc("record_feed_fetch", { p_feed_id: stored.feedId, p_error: "not-reachable" }),
  );
  const failing = await feed(stored.feedId);
  expect(failing).toMatchObject({
    fetch_error: "not-reachable",
    newest_version_id: stored.versionId,
  });
  expect(failing.failing_since).not.toBeNull();

  must(await admin.rpc("record_feed_fetch", { p_feed_id: stored.feedId, p_error: "invalid" }));
  const still = await feed(stored.feedId);
  expect(still.fetch_error).toBe("invalid");
  expect(still.failing_since).toBe(failing.failing_since);

  // A 304 clears the failure and reads the newest version again.
  await readAgo(stored.versionId, 2);
  must(await admin.rpc("record_feed_fetch", { p_feed_id: stored.feedId, p_error: null }));
  expect(await feed(stored.feedId)).toMatchObject({ fetch_error: null, failing_since: null });
  const read = must(
    await admin.from("feed_versions").select("read_at").eq("id", stored.versionId).single(),
  ) as { read_at: string };
  expect(Date.now() - Date.parse(read.read_at)).toBeLessThan(60_000);

  // So does a version stored by a good fetch.
  must(await admin.rpc("record_feed_fetch", { p_feed_id: stored.feedId, p_error: "too-big" }));
  await store("failing", "2");
  expect(await feed(stored.feedId)).toMatchObject({ fetch_error: null, failing_since: null });
});

test("UPD-2: a check fetches the user's feeds an hour after their last fetch, each once", async () => {
  const due = await store("due", "1", { etag: '"due"' });
  const fresh = await store("fresh", "1");
  const notMine = await store("not-mine", "1");
  await subscribe(due.feedId, due.versionId);
  await subscribe(fresh.feedId, fresh.versionId);
  await fetchedAgo(due.feedId, 61);
  await fetchedAgo(notMine.feedId, 61);

  const first = await toCheck();
  const mine = first.filter((row) => urls.includes(row.url));
  expect(mine).toEqual([
    {
      feed_id: due.feedId,
      url: `https://due.example/${run}/learn.json`,
      etag: '"due"',
      last_modified: "Sat, 12 Dec 2026 07:00:00 GMT",
    },
  ]);
  // Marked as fetched now: a second check at the same time finds nothing.
  expect((await toCheck()).filter((row) => row.feed_id === due.feedId)).toEqual([]);
  expect(Date.now() - Date.parse((await feed(due.feedId)).fetched_at ?? "")).toBeLessThan(60_000);
});

test("UPD-2: a check takes the least recently fetched feeds first, at most its limit", async () => {
  const older = await store("older", "1");
  const newer = await store("newer", "1");
  await subscribe(older.feedId, older.versionId);
  await subscribe(newer.feedId, newer.versionId);
  await fetchedAgo(older.feedId, 300);
  await fetchedAgo(newer.feedId, 90);

  const batch = await toCheck(1);
  expect(batch.map((row) => row.feed_id)).toEqual([older.feedId]);
  const next = await toCheck(1);
  expect(next.map((row) => row.feed_id)).toEqual([newer.feedId]);
});

test("UPD-2, DATA-5: a feed whose newest version has an older reader is due after a minute", async () => {
  const old = await store("old-reader", "1", { reader: READER - 1 });
  await subscribe(old.feedId, old.versionId);
  await fetchedAgo(old.feedId, 0);
  expect((await toCheck()).map((row) => row.feed_id)).not.toContain(old.feedId);
  await fetchedAgo(old.feedId, 2);
  expect((await toCheck()).map((row) => row.feed_id)).toContain(old.feedId);
  // The calling reader decides: for a function as old as the version, it isn't due.
  await fetchedAgo(old.feedId, 2);
  expect((await toCheck(100, READER - 1)).map((row) => row.feed_id)).not.toContain(old.feedId);
});

test("DATA-1, UPD-24: users execute none of the source function's functions, nor reach their tables", async () => {
  const calls: Array<[string, Record<string, unknown>]> = [
    ["feeds_to_check", { p_owner: userId, p_reader: READER, p_limit: 1 }],
    ["record_feed_fetch", { p_feed_id: randomUUID(), p_error: null }],
    ["delete_unused_feed_data", {}],
    ["record_source_check", { p_owner: userId, p_seconds: 0 }],
    ["store_feed_part", { p_upload: randomUUID(), p_part: 0, p_content: "[]" }],
    ["store_feed_version_from_parts", { p_upload: randomUUID(), p_parts: 0, p_version: {} }],
  ];
  for (const [name, args] of calls) {
    const { error } = await user.rpc(name, args);
    expect(error?.code, name).toBe("42501");
  }
  // Nor do they read or write the check limit (UPD-24).
  expect((await user.from("source_checks").select("owner_id")).error?.code).toBe("42501");
  const written = await user.from("source_checks").insert({ owner_id: userId });
  expect(written.error?.code).toBe("42501");
  // Nor the parts of a large feed (DATA-11).
  expect((await user.from("feed_upload_parts").select("part")).error?.code).toBe("42501");
});

test("DATA-7: the backend keeps what users learn from, and deletes the rest a day after its last read", async () => {
  // A subscribed feed with an accepted copy, a newest version, an old preview
  // and a fresh one.
  const accepted = await store("kept", "accepted");
  await subscribe(accepted.feedId, accepted.versionId);
  const oldPreview = await store("kept", "old-preview");
  const freshPreview = await store("kept", "fresh-preview");
  const newest = await store("kept", "newest");
  for (const version of [accepted, oldPreview, newest]) await readAgo(version.versionId, 25);
  await readAgo(freshPreview.versionId, 23);

  // A feed nobody subscribes to, previewed two days ago.
  const unused = await store("unused", "1");
  await readAgo(unused.versionId, 48);

  // A removed source the user learned: an event names its skill and revision.
  // The event comes before the version is moved back in time, so a cleanup
  // that another test runs meanwhile keeps the feed too.
  const removed = await store("removed", "1");
  const event = {
    id: randomUUID(),
    kind: "review",
    skill_id: `${removed.feedId}/a/recall`,
    revision: removed.revision,
    rating: 3,
    shown_at: "2026-12-10T10:00:00Z",
    answered_at: "2026-12-10T10:00:05Z",
    utc_offset: 60,
  };
  expect((await user.rpc("save_learning_events", { p_events: [event] })).error).toBeNull();
  await readAgo(removed.versionId, 48);

  must(await admin.rpc("delete_unused_feed_data"));

  expect(await exists("feed_versions", "id", accepted.versionId)).toBe(true);
  expect(await exists("feed_versions", "id", newest.versionId)).toBe(true);
  expect(await exists("feed_versions", "id", freshPreview.versionId)).toBe(true);
  expect(await exists("feed_versions", "id", oldPreview.versionId)).toBe(false);
  expect(await exists("item_revisions", "revision", oldPreview.revision)).toBe(false);

  expect(await exists("feeds", "id", unused.feedId)).toBe(false);
  expect(await exists("item_revisions", "revision", unused.revision)).toBe(false);

  // SRC-24: the removed source's feed and the revision its event names stay.
  expect(await exists("feed_versions", "id", removed.versionId)).toBe(false);
  expect(await exists("feeds", "id", removed.feedId)).toBe(true);
  expect((await feed(removed.feedId)).newest_version_id).toBeNull();
  expect(await exists("item_revisions", "revision", removed.revision)).toBe(true);
});

test("DATA-7: a newest version is kept only while someone subscribes to its feed", async () => {
  const stored = await store("unsubscribed-newest", "1");
  await readAgo(stored.versionId, 25);
  expect((await feed(stored.feedId)).newest_version_id).toBe(stored.versionId);
  must(await admin.rpc("delete_unused_feed_data"));
  expect(await exists("feed_versions", "id", stored.versionId)).toBe(false);
  expect(await exists("feeds", "id", stored.feedId)).toBe(false);
});
