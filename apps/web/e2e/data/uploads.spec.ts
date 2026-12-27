// Uploads from private repositories on the local stack: the local source
// server takes the files and the feed with an access token, and the database
// decides who has a file, what an upload changes and which files go
// (docs/architecture/uploads.md, media.md and data-model.md, DATA-1, DATA-3,
// DATA-7). Both users are the test's own, since it deletes what they have.
import { createHash, randomUUID } from "node:crypto";
import { gzipSync } from "node:zlib";
import { createClient } from "@aws-amplifygen3/backend-client-js";
import { expect, test } from "@playwright/test";
import { call, connect } from "../agent";
import { testUser } from "../client";

const BACKEND = "http://localhost:3001";
const SOURCES = "http://localhost:3002";
const PUBLISHABLE_KEY = "hpk_v1.local";

type Client = ReturnType<typeof createClient>;
type User = { client: Client; id: string; token: string };
type Word = { id: string; word?: string; sound?: Uint8Array; image?: Uint8Array };

/** service_role: the local stack accepts any SigV4 signature, as the source function's role is accepted deployed. */
const admin = createClient(BACKEND, {
  awsCredentialsProvider: async () => ({ accessKeyId: "local", secretAccessKey: "local" }),
});

const publicUrl = `https://public.example/${randomUUID()}`;

let owner: User;
let other: User;

const sha = (bytes: Uint8Array) => createHash("sha256").update(bytes).digest("hex");
/** A sound no other run has: notablia knows an MP3 by its first bytes (MEDIA-3). */
const sound = () => new Uint8Array(Buffer.from(`ID3${randomUUID()}`));
/** A picture no other run has. */
const picture = () => new Uint8Array(Buffer.from(`RIFF0000WEBP${randomUUID()}`));
const daysAgo = (days: number) => new Date(Date.now() - days * 86_400_000).toISOString();

function must<T>(result: { data: T; error: { message: string } | null }): T {
  if (result.error) throw new Error(result.error.message);
  return result.data;
}

async function signedIn(user: "E2E_UPLOADS" | "E2E_UPLOADS_OTHER"): Promise<User> {
  const { email, password } = testUser(user);
  const client = createClient(BACKEND, PUBLISHABLE_KEY, { auth: { authMode: "token" } });
  const { error } = await client.auth.signIn.email({ email, password });
  if (error) throw new Error(error.message);
  const id = (await client.auth.getSession()).data.session?.user.id;
  if (!id) throw new Error("no session");
  const token = must(
    await client.rpc("create_access_token", { p_name: "Repository", p_days: 30 }),
  ) as string;
  return { client, id, token };
}

async function send(user: User, method: string, path: string, body?: Uint8Array | string) {
  const response = await fetch(`${SOURCES}/upload${path}`, {
    method,
    headers: { authorization: `Bearer ${user.token}` },
    ...(body === undefined ? {} : { body: body as BodyInit }),
  });
  const text = await response.text();
  return { status: response.status, body: text ? JSON.parse(text) : null };
}

const missing = async (user: User, ...files: Uint8Array[]) =>
  (await send(user, "POST", "/files", JSON.stringify({ files: files.map(sha) }))).body.missing;

const put = (user: User, file: Uint8Array) => send(user, "PUT", `/files/${sha(file)}`, file);

/** A vocabulary list as vocabulary.mjs builds it. */
function list(words: Word[]) {
  const feed = {
    format: 1,
    source: { title: "English vocabulary", language: "en" },
    items: words.map(({ id, word = id, sound, image }) => ({
      id,
      kind: "vocab",
      policy: "memorize",
      word,
      translation: `de ${word}`,
      language: "en",
      translationLanguage: "de",
      ...(sound ? { sound: { src: `sounds/${id}.mp3`, sha256: sha(sound) } } : {}),
      ...(image ? { image: { src: `images/${id}.webp`, sha256: sha(image) } } : {}),
    })),
  };
  return new Uint8Array(gzipSync(JSON.stringify(feed)));
}

const upload = (user: User, words: Word[], source?: string) =>
  send(user, "POST", source ? `?source=${source}` : "", list(words));

/** An upload with `--review` (UP-13). */
const uploadForReview = (user: User, words: Word[], source?: string) =>
  send(user, "POST", `?review=1${source ? `&source=${source}` : ""}`, list(words));

/** The user's own view of a source, as the app reads it. */
async function sourceOf(user: User, feedId: string) {
  const rows = must(
    await user.client
      .from("subscriptions")
      .select(
        "accepted_version_id, auto_update, updated_new, updated_changed, updated_removed, feeds(origin, newest_version_id, fetched_at)",
      )
      .eq("feed_id", feedId),
  ) as unknown as Array<{
    accepted_version_id: string | null;
    auto_update: boolean;
    updated_new: number | null;
    updated_changed: number | null;
    updated_removed: number | null;
    feeds: { origin: string; newest_version_id: string; fetched_at: string | null };
  }>;
  const [row] = rows;
  if (!row) throw new Error("no subscription");
  const { feeds: feed, ...subscription } = row;
  return { ...subscription, ...feed };
}

async function hasFile(file: Uint8Array) {
  const rows = must(await admin.from("media").select("sha256").eq("sha256", sha(file)));
  return (rows as unknown[]).length > 0;
}

/** The upload of a test that runs at the same time may be the one that deletes the file, and still be at it. */
async function isGone(file: Uint8Array) {
  await expect.poll(() => hasFile(file)).toBe(false);
}

async function clean() {
  const ids = [owner.id, other.id];
  await admin.from("subscriptions").delete().in("owner_id", ids);
  await admin.from("feeds").delete().in("owner_id", ids);
  await admin.from("media_uploads").delete().in("owner_id", ids);
  await admin.from("feeds").delete().eq("url", publicUrl);
}

test.describe.configure({ mode: "serial" });

test.beforeAll(async () => {
  [owner, other] = await Promise.all([signedIn("E2E_UPLOADS"), signedIn("E2E_UPLOADS_OTHER")]);
});

test.afterAll(clean);

test("UP-6, UP-8, UP-10: the files go first, then the feed becomes a source at once", async () => {
  const [a, b] = [sound(), sound()];
  const words = [{ id: "a", sound: a }, { id: "b", sound: b }, { id: "c" }];
  expect(await missing(owner, a, b)).toEqual([sha(a), sha(b)]);
  expect((await put(owner, a)).status).toBe(204);
  expect(await missing(owner, a, b)).toEqual([sha(b)]);

  // A feed never names a file that isn't there.
  const early = await upload(owner, words);
  expect(early.status).toBe(422);
  expect(early.body.error).toContain("items[1].sound: notablia doesn't have this file.");

  expect((await put(owner, b)).status).toBe(204);
  const stored = await upload(owner, words);
  expect(stored).toMatchObject({
    status: 200,
    body: { title: "English vocabulary", result: "added", added: 3, changed: 0, removed: 0 },
  });
  const source = await sourceOf(owner, stored.body.source);
  expect(source).toMatchObject({
    accepted_version_id: source.newest_version_id,
    auto_update: true,
    origin: "repository",
    updated_new: null,
  });
  expect(source.fetched_at).not.toBeNull();
  // The source uses the files now, so they need no upload of their own.
  expect(await missing(owner, a, b)).toEqual([]);
  expect(must(await admin.from("media_uploads").select("sha256").eq("owner_id", owner.id))).toEqual(
    [],
  );

  // UP-3: the next upload finds the source.
  expect((await send(owner, "GET", "")).body.sources).toEqual([
    {
      id: stored.body.source,
      title: "English vocabulary",
      origin: "repository",
      added: true,
      items: 3,
    },
  ]);
});

test("UP-11: a later upload counts at once, and says what changed", async () => {
  const file = sound();
  const { source } = (await upload(owner, [{ id: "a" }, { id: "b" }, { id: "c" }])).body;
  await put(owner, file);
  const next = [{ id: "a", sound: file }, { id: "b" }, { id: "d" }, { id: "e" }];
  expect((await upload(owner, next, source)).body).toMatchObject({
    source,
    result: "updated",
    added: 2,
    changed: 1,
    removed: 1,
  });
  const updated = await sourceOf(owner, source);
  expect(updated).toMatchObject({
    accepted_version_id: updated.newest_version_id,
    updated_new: 2,
    updated_changed: 1,
    updated_removed: 1,
  });

  // The same feed again changes nothing, and the last update stays.
  expect((await upload(owner, next, source)).body).toMatchObject({
    result: "unchanged",
    added: 0,
    changed: 0,
    removed: 0,
  });
  expect(await sourceOf(owner, source)).toMatchObject({
    accepted_version_id: updated.newest_version_id,
    updated_new: 2,
  });
});

test("UP-11, DATA-3: with Update automatically off, an upload waits as an update", async () => {
  const { source } = (await upload(owner, [{ id: "a" }])).body;
  const before = await sourceOf(owner, source);
  const off = await owner.client
    .from("subscriptions")
    .update({ auto_update: false })
    .eq("feed_id", source);
  expect(off.error).toBeNull();
  const later = await upload(owner, [{ id: "a" }, { id: "b" }], source);
  expect(later.body).toMatchObject({ result: "waits", added: 1 });
  const waiting = await sourceOf(owner, source);
  expect(waiting.accepted_version_id).toBe(before.accepted_version_id);
  expect(waiting.newest_version_id).not.toBe(before.newest_version_id);
  // It stays off, and the user can switch it on again.
  expect(waiting.auto_update).toBe(false);
  const on = await owner.client
    .from("subscriptions")
    .update({ auto_update: true })
    .eq("feed_id", source);
  expect(on.error).toBeNull();
});

test("UP-3, UP-9: an upload takes over a source from a file, with its item IDs", async () => {
  const words = [{ id: "a" }, { id: "b" }];
  const stored = must(
    await admin.rpc("store_feed_version", {
      p_url: null,
      p_content_hash: `sha256:${randomUUID()}`,
      p_reader: 5,
      p_format: 1,
      p_title: "English vocabulary",
      p_author: null,
      p_homepage: null,
      p_language: "en",
      p_skipped_count: 0,
      p_items: [],
      p_owner: owner.id,
    }),
  ) as Array<{ feed_id: string; version_id: string }>;
  const [file] = stored;
  if (!file) throw new Error("no source from a file");
  must(
    await owner.client
      .from("subscriptions")
      .insert({ feed_id: file.feed_id, accepted_version_id: file.version_id }),
  );

  const answer = await upload(owner, words, file.feed_id);
  expect(answer.body).toMatchObject({ source: file.feed_id, result: "updated", added: 2 });
  const source = await sourceOf(owner, file.feed_id);
  expect(source).toMatchObject({
    accepted_version_id: source.newest_version_id,
    origin: "repository",
    auto_update: true,
    updated_new: 2,
  });

  // From then on, only the repository changes it.
  const agent = await connect(`${SOURCES}/mcp`, owner.token);
  await expect(call(agent, "update_source", { id: file.feed_id, remove: ["a"] })).rejects.toThrow(
    "A repository uploads this source. Change it there.",
  );
  await agent.close();
});

test("UP-10: an agent's source that still waits is added by an upload", async () => {
  const agent = await connect(`${SOURCES}/mcp`, owner.token);
  const { id } = await call(agent, "create_source", {
    format: 1,
    source: { title: "Written by an agent", language: "en" },
    items: [{ id: "a", kind: "concept", policy: "memorize", term: "A", body: "About A." }],
  });
  await agent.close();
  expect((await upload(owner, [{ id: "b" }], id)).body.result).toBe("updated");
  const source = await sourceOf(owner, id);
  expect(source).toMatchObject({
    accepted_version_id: source.newest_version_id,
    origin: "repository",
    updated_new: null,
  });
});

test("UP-13: with --review, a new source waits until the user adds it", async () => {
  const added = await uploadForReview(owner, [{ id: "a" }]);
  expect(added.body).toMatchObject({ result: "waits-to-be-added", added: 1 });
  const { source } = added.body;
  expect(await sourceOf(owner, source)).toMatchObject({
    accepted_version_id: null,
    auto_update: false,
    origin: "repository",
  });

  // It keeps waiting when it is uploaded again, whether with --review or not.
  for (const [id, again] of [
    ["b", uploadForReview],
    ["c", upload],
  ] as const) {
    const { body } = await again(owner, [{ id: "a" }, { id }], source);
    expect(body).toMatchObject({ result: "waits-to-be-added" });
    expect((await sourceOf(owner, source)).accepted_version_id).toBeNull();
  }

  // The user adds what they saw, as the app does.
  const { newest_version_id } = await sourceOf(owner, source);
  const accepted = await owner.client
    .from("subscriptions")
    .update({ accepted_version_id: newest_version_id })
    .eq("feed_id", source);
  expect(accepted.error).toBeNull();
  // Update automatically stays off, so the next change waits too.
  expect((await upload(owner, [{ id: "d" }], source)).body.result).toBe("waits");
});

test("UP-13: with --review, a change of a source waits, and so do later ones", async () => {
  const { source } = (await upload(owner, [{ id: "a" }])).body;
  const before = await sourceOf(owner, source);
  expect(before.auto_update).toBe(true);
  const words = [{ id: "a" }, { id: "b" }];
  expect((await uploadForReview(owner, words, source)).body).toMatchObject({
    result: "waits",
    added: 1,
  });
  const waiting = await sourceOf(owner, source);
  expect(waiting).toMatchObject({
    accepted_version_id: before.accepted_version_id,
    auto_update: false,
  });
  expect(waiting.newest_version_id).not.toBe(before.newest_version_id);
  expect((await upload(owner, [{ id: "c" }], source)).body.result).toBe("waits");
  expect((await sourceOf(owner, source)).accepted_version_id).toBe(before.accepted_version_id);
});

test("UP-13: the first upload of an agent's source accepts nothing with --review", async () => {
  const agent = await connect(`${SOURCES}/mcp`, owner.token);
  const { id } = await call(agent, "create_source", {
    format: 1,
    source: { title: "Prints", language: "en" },
    items: [{ id: "a", kind: "concept", policy: "memorize", term: "A", body: "About A." }],
  });
  await agent.close();
  // The user adds it, and the agent then uploads it with pictures.
  const { newest_version_id: first } = await sourceOf(owner, id);
  const { error } = await owner.client
    .from("subscriptions")
    .update({ accepted_version_id: first })
    .eq("feed_id", id);
  expect(error).toBeNull();
  expect((await uploadForReview(owner, [{ id: "b" }], id)).body.result).toBe("waits");
  expect(await sourceOf(owner, id)).toMatchObject({
    accepted_version_id: first,
    auto_update: false,
    origin: "repository",
  });
});

test("MEDIA-1, MEDIA-3: a word's picture is stored and used like its sound", async () => {
  const [spoken, shown] = [sound(), picture()];
  expect(await missing(owner, spoken, shown)).toEqual([sha(spoken), sha(shown)]);
  await put(owner, spoken);
  const withoutPicture = await upload(owner, [{ id: "a", sound: spoken, image: shown }]);
  expect(withoutPicture.body.error).toContain("items[0].image: notablia doesn't have this file.");
  expect((await put(owner, shown)).status).toBe(204);
  expect((await upload(owner, [{ id: "a", sound: spoken, image: shown }])).status).toBe(200);
  expect(await missing(owner, spoken, shown)).toEqual([]);
  const rows = must(await admin.from("media").select("type").eq("sha256", sha(shown)));
  expect(rows).toEqual([{ type: "image/webp" }]);
});

test("UP-6, UP-8: nobody uses another user's file or source", async () => {
  const file = sound();
  await put(owner, file);
  const { source } = (await upload(owner, [{ id: "a", sound: file }])).body;

  // The other user learns nothing of the file, and can't name it in a feed,
  // neither themselves nor through an address anyone can publish.
  expect(await missing(other, file)).toEqual([sha(file)]);
  expect((await upload(other, [{ id: "x", sound: file }])).status).toBe(422);
  must(
    await admin.rpc("store_feed_version", {
      p_url: publicUrl,
      p_content_hash: `sha256:${randomUUID()}`,
      p_reader: 5,
      p_format: 1,
      p_title: "Public",
      p_author: null,
      p_homepage: null,
      p_language: "en",
      p_skipped_count: 0,
      p_items: [
        {
          item_id: "x",
          position: 0,
          revision: `sha256:${randomUUID()}`,
          kind: "vocab",
          content: {},
          policy: "memorize",
          url: null,
          media: [sha(file)],
        },
      ],
    }),
  );
  expect(await missing(other, file)).toEqual([sha(file)]);
  expect((await upload(other, [{ id: "x" }], source)).status).toBe(404);

  // Nor does the function hand it to their device (MEDIA-9).
  const served = async (user: User) => {
    const { data } = await user.client.auth.token();
    const response = await fetch(`${SOURCES}/media`, {
      method: "POST",
      headers: { authorization: `Bearer ${data?.token}` },
      body: JSON.stringify({ files: [sha(file)] }),
    });
    expect(response.status).toBe(200);
    return Buffer.from(await response.arrayBuffer());
  };
  expect((await served(owner)).subarray(-file.length).equals(file)).toBe(true);
  expect((await served(other)).toString()).toContain(`"files":[],"missing":["${sha(file)}"]`);

  // Sending the file proves that they have it.
  expect((await put(other, file)).status).toBe(204);
  expect((await upload(other, [{ id: "x", sound: file }])).body.result).toBe("added");
});

test("DATA-7, MEDIA-8, UP-7: a file goes a day after its upload, or when its last source goes", async () => {
  const [unused, used] = [sound(), sound()];
  await put(owner, unused);
  await put(owner, used);
  const { source } = (await upload(owner, [{ id: "a", sound: used }])).body;
  // Every upload cleans up; the files of today stay.
  await upload(owner, [{ id: "a", sound: used }], source);
  expect([await hasFile(unused), await hasFile(used)]).toEqual([true, true]);

  must(
    await admin
      .from("media_uploads")
      .update({ uploaded_at: daysAgo(1.1) })
      .eq("sha256", sha(unused)),
  );
  await upload(owner, [{ id: "a", sound: used }], source);
  await isGone(unused);
  expect(await hasFile(used)).toBe(true);
  expect(await missing(owner, unused)).toEqual([sha(unused)]);

  must(await owner.client.rpc("remove_hosted_source", { p_feed: source }));
  await upload(owner, [{ id: "z" }]);
  await isGone(used);
});

test("UP-7: a file that is being deleted is neither offered nor sent until it is gone", async () => {
  const file = sound();
  await put(owner, file);
  must(
    await admin
      .from("media")
      .update({ deleting_at: new Date().toISOString() })
      .eq("sha256", sha(file)),
  );
  expect(await missing(owner, file)).toEqual([sha(file)]);
  expect((await put(owner, file)).status).toBe(503);
  must(await admin.rpc("forget_media", { p_hashes: [sha(file)] }));
  expect((await put(owner, file)).status).toBe(204);
  expect(await missing(owner, file)).toEqual([]);
});

test("UP-7: a user's unused files have a limit, also when sent at once", async () => {
  const begin = (file: string, limit: number) =>
    admin.rpc("begin_media_upload", {
      p_owner: other.id,
      p_sha256: file,
      p_type: "audio/mpeg",
      p_bytes: 40,
      p_limit: limit,
    });
  await admin.from("media_uploads").delete().eq("owner_id", other.id);
  const files = Array.from({ length: 5 }, () => sha(sound()));
  const answers = await Promise.all(files.map(async (file) => must(await begin(file, 100))));
  expect(answers.filter((answer) => answer === "send")).toHaveLength(2);
  expect(answers.filter((answer) => answer === "full")).toHaveLength(3);
  // The same file again doesn't count twice.
  const sent = files[answers.indexOf("send")];
  if (!sent) throw new Error("no file was taken");
  expect(must(await begin(sent, 100))).toBe("send");
});

test("DATA-1, DATA-4: users reach neither the files' tables nor their functions", async () => {
  for (const client of [owner.client, createClient(BACKEND, PUBLISHABLE_KEY)]) {
    for (const table of ["media", "media_uploads", "item_revision_media"]) {
      expect((await client.from(table).select()).error?.code, table).toBe("42501");
      expect((await client.from(table).insert({})).error?.code, table).toBe("42501");
    }
    for (const [fn, args] of Object.entries({
      user_media: { p_owner: owner.id, p_hashes: [] },
      begin_media_upload: {
        p_owner: owner.id,
        p_sha256: "0".repeat(64),
        p_type: "audio/mpeg",
        p_bytes: 1,
        p_limit: 1,
      },
      finish_media_upload: { p_sha256: "0".repeat(64) },
      claim_unused_media: { p_limit: 1 },
      forget_media: { p_hashes: [] },
      count_changes: { p_from: randomUUID(), p_to: randomUUID() },
      store_upload: { p_upload: randomUUID(), p_parts: 1, p_version: {} },
    })) {
      expect((await client.rpc(fn, args)).error?.code, fn).toBe("42501");
    }
  }
});
