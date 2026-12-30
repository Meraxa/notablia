// Learning events on the account (docs/architecture/sync.md and data-model.md,
// "learning_events"). Runs in Node against the local stack's Data API as two
// users, signed out, and as service_role to clean up: SQL can't stand in for a
// user, because it bypasses row level security.
import { randomUUID } from "node:crypto";
import { createClient } from "@aws-amplifygen3/backend-client-js";
import { expect, test } from "@playwright/test";

const BACKEND = "http://localhost:3001";
const PUBLISHABLE_KEY = "hpk_v1.local";

type Client = ReturnType<typeof createClient>;
type Stored = { number: number; id: string; answered_at: string; shown_at: string };

async function signedIn(prefix: "E2E" | "E2E_OTHER"): Promise<{ client: Client; id: string }> {
  const email = process.env[`${prefix}_EMAIL`];
  const password = process.env[`${prefix}_PASSWORD`];
  if (!email || !password) throw new Error("e2e/global-setup.ts didn't run");
  const client = createClient(BACKEND, PUBLISHABLE_KEY, { auth: { authMode: "token" } });
  const { error } = await client.auth.signIn.email({ email, password });
  if (error) throw new Error(error.message);
  const id = (await client.auth.getSession()).data.session?.user.id;
  if (!id) throw new Error("no session");
  return { client, id };
}

const admin = createClient(BACKEND, {
  awsCredentialsProvider: async () => ({ accessKeyId: "local", secretAccessKey: "local" }),
});

// Skill IDs and revisions of the forms KIND-7 and FEED-6 give them (SYNC-2).
// The feed exists, since events of a feed that doesn't are skipped (HOST-14).
let feedId: string;
const feedUrl = `https://events.example/${randomUUID()}/learn.json`;
const revisionOf = (digit: string) => `sha256:${digit.repeat(64)}`;

let owner: { client: Client; id: string };
let other: { client: Client; id: string };

/** A rating as a device uploads it, answered at `at`. */
function review(at: string, rating = 3) {
  return {
    id: randomUUID(),
    kind: "review",
    skill_id: `${feedId}/item-1/recall`,
    revision: revisionOf("a"),
    rating,
    shown_at: at,
    answered_at: at,
    utc_offset: 60,
  };
}

/** A feedback on a quote, answered at `at`. */
function feedback(at: string, value = "fine") {
  return {
    id: randomUUID(),
    kind: "resurface",
    skill_id: `${feedId}/quote-1/resurface`,
    revision: revisionOf("d"),
    feedback: value,
    shown_at: at,
    answered_at: at,
    utc_offset: -300,
  };
}

/** A reset of a skill when the user starts an item over (UPD-11), made at `at`. */
function reset(at: string) {
  return {
    id: randomUUID(),
    kind: "reset",
    skill_id: `${feedId}/item-1/recall`,
    revision: revisionOf("e"),
    shown_at: at,
    answered_at: at,
    utc_offset: 60,
  };
}

/** A finished lesson (CRS-9), made at `at`. */
function study(at: string) {
  return {
    id: randomUUID(),
    kind: "study",
    skill_id: `${feedId}/lessons/rating/study`,
    revision: revisionOf("f"),
    rating: null,
    feedback: null,
    shown_at: at,
    answered_at: at,
    utc_offset: 60,
  };
}

/** Saves events as `who`: how many were new, or the error's code. */
async function save(who: Client, events: unknown) {
  const { data, error } = await who.rpc("save_learning_events", { p_events: events });
  return { stored: data as number | null, code: error?.code };
}

/** The user's events in the order a device fetches them (SYNC-5). */
async function read(who: Client, after = 0): Promise<Stored[]> {
  const { data, error } = await who
    .from("learning_events")
    .select("number, id, answered_at, shown_at")
    .gt("number", after)
    .order("number");
  if (error) throw new Error(error.message);
  return data as Stored[];
}

test.describe.configure({ mode: "serial" });

async function clean() {
  await admin.from("learning_events").delete().in("owner_id", [owner.id, other.id]);
  // Numbers outlive their events (SYNC-3); the tests count from 1.
  await admin.from("learning_event_numbers").delete().in("owner_id", [owner.id, other.id]);
}

test.beforeAll(async () => {
  [owner, other] = await Promise.all([signedIn("E2E"), signedIn("E2E_OTHER")]);
  const { data, error } = await admin.rpc("store_feed_version", {
    p_url: feedUrl,
    p_content_hash: `sha256:${randomUUID()}`,
    p_reader: 1,
    p_format: 1,
    p_title: "Events",
    p_author: null,
    p_homepage: null,
    p_language: "en",
    p_skipped_count: 0,
    p_items: [],
  });
  if (error) throw new Error(error.message);
  const [row] = (Array.isArray(data) ? data : [data]) as Array<{ feed_id: string }>;
  if (!row) throw new Error("store_feed_version returned no IDs");
  feedId = row.feed_id;
  await clean();
});

test.afterAll(async () => {
  await clean();
  // Deleting the feed deletes its version.
  await admin.from("feeds").delete().eq("url", feedUrl);
});

test("SYNC-2, SYNC-3: events are stored once and numbered in the order they happened", async () => {
  const later = review("2026-12-01T10:05:00Z", 4);
  const earlier = review("2026-12-01T10:00:00Z", 1);
  const quote = feedback("2026-12-01T10:02:00Z", "more");
  expect(await save(owner.client, [later, earlier, quote])).toEqual({
    stored: 3,
    code: undefined,
  });
  expect((await read(owner.client)).map((e) => [e.number, e.id])).toEqual([
    [1, earlier.id],
    [2, quote.id],
    [3, later.id],
  ]);

  // Sent again, also twice in one request, alongside a new one: only the new one is stored.
  const next = review("2026-12-01T09:00:00Z");
  expect(await save(owner.client, [earlier, later, next, next])).toEqual({
    stored: 1,
    code: undefined,
  });
  const events = await read(owner.client);
  expect(events).toHaveLength(4);
  // Numbered after the highest, even though it happened before the others (SYNC-3).
  expect(events[3]).toMatchObject({ number: 4, id: next.id });
  expect((await read(owner.client, 3)).map((e) => e.id)).toEqual([next.id]);
});

test("SYNC-3: uploads at the same time are numbered one after the other, without gaps", async () => {
  const batches = Array.from({ length: 5 }, (_, b) =>
    Array.from({ length: 20 }, (_, i) =>
      review(new Date(Date.UTC(2026, 11, 2, b, i)).toISOString()),
    ),
  );
  const results = await Promise.all(batches.map((batch) => save(owner.client, batch)));
  expect(results.map((r) => r.stored)).toEqual([20, 20, 20, 20, 20]);
  const numbers = (await read(owner.client)).map((e) => e.number);
  expect(numbers).toEqual(Array.from({ length: 104 }, (_, i) => i + 1));
});

test("SYNC-2: a review's feedback and a feedback's rating may be null, as the app sends them", async () => {
  await clean();
  const at = "2026-12-03T09:00:00Z";
  const result = await save(owner.client, [
    { ...review(at), feedback: null },
    { ...feedback(at), rating: null },
  ]);
  expect(result).toEqual({ stored: 2, code: undefined });
});

test("UPD-11, SYNC-2: a reset is stored like the other events, with neither rating nor feedback", async () => {
  await clean();
  const before = review("2026-12-04T10:00:00Z");
  const start = reset("2026-12-04T11:00:00Z");
  const withNulls = { ...reset("2026-12-04T12:00:00Z"), rating: null, feedback: null };
  expect(await save(owner.client, [before, start, withNulls])).toEqual({
    stored: 3,
    code: undefined,
  });
  const { data } = await owner.client
    .from("learning_events")
    .select("kind, rating, feedback")
    .order("number");
  expect(data).toEqual([
    { kind: "review", rating: 3, feedback: null },
    { kind: "reset", rating: null, feedback: null },
    { kind: "reset", rating: null, feedback: null },
  ]);
});

test("CRS-9, SYNC-2: a finished lesson is stored like the other events, with neither rating nor feedback", async () => {
  await clean();
  const finished = study("2026-12-05T09:00:00Z");
  expect(await save(owner.client, [review("2026-12-05T08:59:00Z"), finished])).toEqual({
    stored: 2,
    code: undefined,
  });
  const { data } = await owner.client
    .from("learning_events")
    .select("id, kind, skill_id, revision, rating, feedback")
    .order("number");
  expect(data?.[1]).toEqual({
    id: finished.id,
    kind: "study",
    skill_id: finished.skill_id,
    revision: finished.revision,
    rating: null,
    feedback: null,
  });
});

test("SYNC-4: a time later than now is stored as now", async () => {
  await clean();
  const future = review("2099-01-01T00:00:00Z");
  expect((await save(owner.client, [future])).stored).toBe(1);
  const [stored] = await read(owner.client);
  expect(Date.parse(stored?.answered_at ?? "")).toBeLessThanOrEqual(Date.now() + 60_000);
  expect(Date.parse(stored?.shown_at ?? "")).toBeLessThanOrEqual(Date.now() + 60_000);
});

test("SYNC-2, SYNC-13: an event that can't be read refuses the whole request", async () => {
  await clean();
  const at = "2026-12-03T10:00:00Z";
  const good = review(at);
  for (const bad of [
    { ...review(at), kind: "rename" },
    { ...review(at), rating: 5 },
    { ...review(at), rating: 2.5 },
    { ...review(at), rating: "3" },
    { ...review(at), feedback: "fine" },
    { ...feedback(at), feedback: "never" },
    { ...feedback(at), rating: 3 },
    { ...reset(at), rating: 1 },
    { ...reset(at), feedback: "fine" },
    { ...study(at), rating: 3 },
    { ...study(at), feedback: "more" },
    { ...review(at), id: "not-a-uuid" },
    { ...review(at), id: undefined },
    { ...review(at), skill_id: "" },
    { ...review(at), skill_id: "feed-a/item-1/recall" },
    { ...review(at), skill_id: `${feedId}/item-1` },
    { ...review(at), skill_id: `${feedId}/Item-1/recall` },
    { ...review(at), skill_id: `${feedId}/${"a".repeat(129)}/recall` },
    { ...review(at), skill_id: `${feedId}/item-1/recall`.padEnd(100_000, "x") },
    { ...review(at), revision: undefined },
    { ...review(at), revision: "sha256:abc" },
    { ...review(at), revision: revisionOf("A") },
    { ...review(at), answered_at: "not a time" },
    { ...review(at), shown_at: undefined },
    { ...review(at), utc_offset: 900 },
    { ...review(at), utc_offset: undefined },
  ]) {
    const result = await save(owner.client, [good, bad]);
    // Class 22, by which the app tells it from any other failure (SYNC-13).
    expect.soft(result.code, JSON.stringify(bad)).toMatch(/^22/);
  }
  expect(await read(owner.client)).toEqual([]);
  expect((await save(owner.client, "not an array")).code).toBeDefined();
  const tooMany = Array.from({ length: 501 }, () => review(at));
  expect((await save(owner.client, tooMany)).code).toBeDefined();
  expect(await read(owner.client)).toEqual([]);
  const most = Array.from({ length: 500 }, () => review(at));
  expect(await save(owner.client, most)).toEqual({ stored: 500, code: undefined });
});

test("DATA-9: a user reads only their own events, numbered on their own", async () => {
  await clean();
  await save(owner.client, [review("2026-12-04T10:00:00Z")]);
  const mine = feedback("2026-12-04T11:00:00Z");
  expect((await save(other.client, [mine])).stored).toBe(1);
  expect((await read(other.client)).map((e) => [e.number, e.id])).toEqual([[1, mine.id]]);
  expect(await read(owner.client)).toHaveLength(1);
  // An event with another user's ID is the caller's own event.
  expect((await save(owner.client, [mine])).stored).toBe(1);
  expect(await read(other.client)).toHaveLength(1);
});

test("DATA-9: users write events only through save_learning_events, and never change them", async () => {
  const insert = await owner.client
    .from("learning_events")
    .insert({ ...review("2026-12-05T10:00:00Z"), number: 99 });
  expect(insert.error?.code).toBe("42501");
  const update = await owner.client.from("learning_events").update({ rating: 1 }).eq("number", 1);
  expect(update.error?.code).toBe("42501");
  const remove = await owner.client.from("learning_events").delete().eq("number", 1);
  expect(remove.error?.code).toBe("42501");
  expect(await read(owner.client)).toHaveLength(2);
  const numbers = await owner.client.from("learning_event_numbers").select();
  expect(numbers.error?.code).toBe("42501");
});

test("DATA-4: signed out, events can't be read or saved", async () => {
  const anon = createClient(BACKEND, PUBLISHABLE_KEY);
  expect((await anon.from("learning_events").select()).error?.code).toBe("42501");
  expect((await save(anon, [review("2026-12-06T10:00:00Z")])).code).toBeDefined();
});

test("SCH-25, SYNC-2: marked events coexist with the old app's reads and uploads", async () => {
  const decision = {
    ...study("2026-12-01T10:00:00Z"),
    skill_id: `${feedId}/item-1/recall`,
    kind: "mark",
  };
  const unmark = {
    ...decision,
    id: randomUUID(),
    kind: "unmark",
    shown_at: "2026-12-01T10:01:00Z",
    answered_at: "2026-12-01T10:01:00Z",
  };
  expect(await save(owner.client, [decision, unmark])).toEqual({ stored: 2, code: undefined });
  for (const kind of ["mark", "unmark"]) {
    for (const invalid of [{ rating: 3 }, { feedback: "fine" }]) {
      expect(
        await save(owner.client, [{ ...decision, id: randomUUID(), kind, ...invalid }]),
      ).toMatchObject({ code: "22023" });
    }
  }
  const time = "2026-12-01T11:00:00Z";
  const old = [review(time), feedback(time), reset(time), study(time)];
  expect(await save(owner.client, old)).toEqual({ stored: 4, code: undefined });
  const { data, error } = await owner.client
    .from("learning_events")
    .select(
      "number, id, kind, skill_id, revision, rating, feedback, shown_at, answered_at, utc_offset",
    )
    .in("id", [decision.id, unmark.id, ...old.map(({ id }) => id)])
    .order("number");
  expect(error).toBeNull();
  const rows = data as Array<{
    id: string;
    kind: string;
    rating: number | null;
    feedback: string | null;
  }>;
  expect(
    rows
      .filter(({ kind }) => ["review", "resurface", "reset", "study"].includes(kind))
      .map(({ id }) => id)
      .sort(),
  ).toEqual(old.map(({ id }) => id).sort());
  expect(rows.filter(({ kind }) => kind === "mark" || kind === "unmark")).toMatchObject([
    { id: decision.id, kind: "mark", rating: null, feedback: null },
    { id: unmark.id, kind: "unmark", rating: null, feedback: null },
  ]);
});
