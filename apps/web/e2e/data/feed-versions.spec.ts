// How the source function stores versions (docs/architecture/data-model.md,
// store_feed_version and DATA-5). Runs in Node against the local stack's Data
// API as service_role, the only role that executes the function (DATA-1).
import { randomUUID } from "node:crypto";
import { createClient } from "@aws-amplifygen3/backend-client-js";
import { READER } from "@notablia/feed";
import { expect, test } from "@playwright/test";

const BACKEND = "http://localhost:3001";

/** service_role: the local stack accepts any SigV4 signature, as the source function's role is accepted deployed. */
const admin = createClient(BACKEND, {
  awsCredentialsProvider: async () => ({ accessKeyId: "local", secretAccessKey: "local" }),
});

const run = randomUUID();
const url = `https://readers.example/${run}/learn.json`;
const revision = `sha256:${run.replaceAll("-", "")}readers`;

function store(reader: number, extra: Record<string, unknown> = {}) {
  return admin.rpc("store_feed_version", {
    p_url: url,
    p_content_hash: `sha256:${run}`,
    p_reader: reader,
    p_format: 1,
    p_title: "Readers",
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
        content: { term: "Reader", body: "Reads feeds." },
        policy: "memorize",
        url: null,
      },
    ],
    ...extra,
  });
}

function ids(result: Awaited<ReturnType<typeof store>>) {
  if (result.error) throw new Error(result.error.message);
  const [row] = (Array.isArray(result.data) ? result.data : [result.data]) as Array<{
    feed_id: string;
    version_id: string;
  }>;
  if (!row) throw new Error("store_feed_version returned no IDs");
  return row;
}

test.afterAll(async () => {
  // Deleting the feed deletes its versions and their items.
  await admin.from("feeds").delete().eq("url", url);
  await admin.from("item_revisions").delete().eq("revision", revision);
});

test("DATA-5: the same file read by a newer reader makes a new version", async () => {
  const first = ids(await store(READER));
  const again = ids(await store(READER));
  expect(again).toEqual(first);

  const newer = ids(await store(READER + 1));
  expect(newer.feed_id).toBe(first.feed_id);
  expect(newer.version_id).not.toBe(first.version_id);

  const versions = await admin
    .from("feed_versions")
    .select("reader")
    .eq("feed_id", first.feed_id)
    .order("reader");
  expect(versions.data).toEqual([{ reader: READER }, { reader: READER + 1 }]);
});

test("FEED-14, FEED-15: a version keeps the source's description, license and credits", async () => {
  const credits = [
    {
      title: "OWASP Top 10:2021",
      author: "OWASP Foundation",
      url: "https://owasp.org/Top10/",
      license: "CC-BY-SA-4.0",
    },
  ];
  const stored = ids(
    await store(READER + 2, {
      p_description: "The ten most critical risks to web applications.",
      p_license: "CC-BY-SA-4.0",
      p_credits: credits,
    }),
  );
  const version = await admin
    .from("feed_versions")
    .select("description, license, credits")
    .eq("id", stored.version_id)
    .single();
  expect(version.data).toEqual({
    description: "The ten most critical risks to web applications.",
    license: "CC-BY-SA-4.0",
    credits,
  });

  // Without them, as an older source function calls it, they are null.
  const without = ids(await store(READER + 3));
  const older = await admin
    .from("feed_versions")
    .select("description, license, credits")
    .eq("id", without.version_id)
    .single();
  expect(older.data).toEqual({ description: null, license: null, credits: null });
});
