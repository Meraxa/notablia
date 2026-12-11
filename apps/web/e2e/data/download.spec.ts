// DEV-5, DEV-6: a subscribed source reaches the device. The page signs in,
// previews a feed this test serves through the local source function,
// subscribes, and runs the app's own download against the local stack.
import { randomUUID } from "node:crypto";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { createClient } from "@aws-amplifygen3/backend-client-js";
import { revision } from "@notablia/feed";
import { expect, test } from "@playwright/test";
import { signIn } from "../client";

type BackendModule = typeof import("../../src/lib/backend");
type DownloadsModule = typeof import("../../src/lib/downloads");
type DbModule = typeof import("../../src/lib/db");

const admin = createClient("http://localhost:3001", {
  awsCredentialsProvider: async () => ({ accessKeyId: "local", secretAccessKey: "local" }),
});

const run = randomUUID();
const ITEMS = 3;
let server: Server;
let feedUrl: string;

test.beforeAll(async () => {
  const items = [];
  for (let position = 0; position < ITEMS; position++) {
    const item = {
      kind: "concept" as const,
      id: `item-${position}`,
      policy: "memorize",
      term: `Term ${position} ${run}`,
      body: `Body **${position}**`,
    };
    items.push({ ...item, revision: await revision(item), url: `https://example.com/${position}` });
  }
  const body = JSON.stringify({
    format: 1,
    source: { title: `Download ${run}`, language: "en", homepage: "https://example.com/" },
    items,
  });
  server = createServer((_req, res) => res.end(body));
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  feedUrl = `http://localhost:${(server.address() as AddressInfo).port}/learn.json`;
});

test.afterAll(async () => {
  await new Promise((resolve) => server.close(resolve));
  const { data } = await admin.from("feeds").select("id").eq("url", feedUrl);
  for (const { id } of (data ?? []) as Array<{ id: string }>) {
    await admin.from("subscriptions").delete().eq("feed_id", id);
    const { data: versions } = await admin.from("feed_versions").select("id").eq("feed_id", id);
    for (const version of (versions ?? []) as Array<{ id: string }>) {
      await admin.from("feed_version_items").delete().eq("version_id", version.id);
    }
    await admin.from("feed_versions").delete().eq("feed_id", id);
    await admin.from("feeds").delete().eq("id", id);
  }
});

test("DEV-5: a subscribed source and its items download to the device", async ({ page }) => {
  await page.goto("/");
  expect(await signIn(page)).toBeNull();
  // The E2E user is shared with tests running in parallel, which may hold
  // subscriptions of their own: the checks look at this test's source only.
  const itemReads: string[] = [];
  page.on("request", (request) => {
    if (request.url().includes("/feed_version_items?")) itemReads.push(request.url());
  });

  const stored = await page.evaluate(
    async ({ url, sources }) => {
      const backendUrl = "/src/lib/backend.ts";
      const downloadsUrl = "/src/lib/downloads.ts";
      const dbUrl = "/src/lib/db.ts";
      const { backend } = (await import(backendUrl)) as BackendModule;
      const { syncSources } = (await import(downloadsUrl)) as DownloadsModule;
      const { deviceDb } = (await import(dbUrl)) as DbModule;

      const { data: token } = await backend().auth.token();
      const response = await fetch(`${sources}/preview`, {
        method: "POST",
        headers: { authorization: `Bearer ${token?.token}`, "content-type": "application/json" },
        body: JSON.stringify({ url }),
      });
      const preview = (await response.json()) as { feedId: string; versionId: string };
      const { error } = await backend()
        .from("subscriptions")
        .insert({ feed_id: preview.feedId, accepted_version_id: preview.versionId });
      if (error) throw new Error(error.message);

      await syncSources();
      await syncSources();
      const db = deviceDb();
      return {
        preview,
        source: await db.sources.get(preview.feedId),
        items: await db.items.where("feedId").equals(preview.feedId).sortBy("position"),
      };
    },
    { url: feedUrl, sources: "http://localhost:3002" },
  );

  expect(
    itemReads.filter((url) => url.includes(stored.preview.versionId)),
    "the version's items are read once: a version on the device isn't downloaded again",
  ).toHaveLength(1);
  expect(stored.source).toMatchObject({
    feedId: stored.preview.feedId,
    versionId: stored.preview.versionId,
    url: feedUrl,
    title: `Download ${run}`,
    author: null,
    homepage: "https://example.com/",
    itemCount: ITEMS,
  });
  expect(stored.items).toHaveLength(ITEMS);
  expect(stored.items[1]).toMatchObject({
    itemId: "item-1",
    position: 1,
    kind: "concept",
    policy: "memorize",
    content: { term: `Term 1 ${run}`, body: "Body **1**" },
    url: "https://example.com/1",
  });
});
