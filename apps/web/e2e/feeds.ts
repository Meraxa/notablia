import { readFileSync } from "node:fs";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { createClient } from "@aws-amplifygen3/backend-client-js";
import { revision } from "@notablia/feed";
import type { BrowserContext, Page } from "@playwright/test";
import { SAMPLE_FEED_URL } from "../src/lib/sources";

// Feeds the tests serve themselves on localhost, which the local source
// function may fetch (SOURCES_ALLOW_LOCAL_FEEDS, docs/architecture/sources.md).

const admin = createClient("http://localhost:3001", {
  awsCredentialsProvider: async () => ({ accessKeyId: "local", secretAccessKey: "local" }),
});

export interface ServedFeed {
  url: string;
  close(): Promise<void>;
}

/** Serves `body` at a learn.json address of its own. */
export async function serveFeed(body: string): Promise<ServedFeed> {
  const server = createServer((_request, response) => response.end(body));
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  return {
    url: `http://localhost:${(server.address() as AddressInfo).port}/learn.json`,
    close: () => new Promise((resolve) => server.close(() => resolve())),
  };
}

/** A feed of concepts with the given title and terms, each with a valid revision. */
export async function conceptFeed(title: string, terms: readonly string[]): Promise<string> {
  const items = [];
  for (const [position, term] of terms.entries()) {
    const item = {
      kind: "concept" as const,
      id: `item-${position}`,
      policy: "memorize",
      term,
      body: `What **${term}** means.`,
    };
    items.push({ ...item, revision: await revision(item) });
  }
  return JSON.stringify({ format: 1, source: { title, language: "en" }, items });
}

/** The sample feed as the docs site serves it at SAMPLE_FEED_URL (docs/sample/learn.json). */
export const SAMPLE_FEED = readFileSync(
  new URL("../../../docs/sample/learn.json", import.meta.url),
  "utf8",
);
export const SAMPLE = JSON.parse(SAMPLE_FEED) as {
  source: { title: string };
  items: unknown[];
};

/**
 * Sends the app's previews of the sample feed to `served` instead, so the
 * tests don't depend on the docs site: the app asks for SAMPLE_FEED_URL, and
 * the source function fetches the copy this test serves.
 */
export async function previewSampleFrom(target: Page | BrowserContext, served: ServedFeed) {
  await target.route("**/preview", (route) => {
    const body = route.request().postDataJSON() as { url?: string } | null;
    if (body?.url !== SAMPLE_FEED_URL) return route.continue();
    return route.continue({ postData: JSON.stringify({ url: served.url }) });
  });
}

/** Deletes everything stored for the feeds at these addresses, subscriptions included. */
export async function deleteFeeds(urls: readonly string[]) {
  for (const url of urls) {
    const { data } = await admin.from("feeds").select("id").eq("url", url);
    for (const { id } of (data ?? []) as Array<{ id: string }>) {
      await admin.from("subscriptions").delete().eq("feed_id", id);
      const { data: versions } = await admin.from("feed_versions").select("id").eq("feed_id", id);
      for (const version of (versions ?? []) as Array<{ id: string }>) {
        await admin.from("feed_version_items").delete().eq("version_id", version.id);
      }
      await admin.from("feed_versions").delete().eq("feed_id", id);
      await admin.from("feeds").delete().eq("id", id);
    }
  }
}
