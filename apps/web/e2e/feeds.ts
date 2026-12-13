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

/** The sample feed as the docs site serves it at SAMPLE_FEED_URL (docs/feeds/how-notablia-works/learn.json). */
export const SAMPLE_FEED = readFileSync(
  new URL("../../../docs/feeds/how-notablia-works/learn.json", import.meta.url),
  "utf8",
);
export const SAMPLE = JSON.parse(SAMPLE_FEED) as {
  source: { title: string };
  items: { policy: string }[];
};

/** The sample's items by policy, as the preview counts them (SRC-6). */
export const SAMPLE_POLICIES = SAMPLE.items.reduce<Record<string, number>>((counts, { policy }) => {
  counts[policy] = (counts[policy] ?? 0) + 1;
  return counts;
}, {});

/**
 * Sends the app's previews of `address` to `served` instead: the source
 * function fetches the copy this test serves, and the preview shows `address`
 * as the app asked for it.
 */
export async function previewAs(
  target: Page | BrowserContext,
  address: string,
  served: ServedFeed,
) {
  await target.route("**/preview", async (route) => {
    const body = route.request().postDataJSON() as { url?: string } | null;
    if (body?.url !== address) return route.continue();
    // Node's fetch: Playwright's route.fetch waits about 10 seconds for this server.
    const request = route.request();
    const sent = await request.allHeaders();
    const response = await fetch(request.url(), {
      method: "POST",
      headers: {
        authorization: sent.authorization ?? "",
        "content-type": "application/json",
        origin: sent.origin ?? "",
      },
      body: JSON.stringify({ url: served.url }),
    });
    const answer = (await response.json()) as { url?: string };
    if (answer.url) answer.url = address;
    const cors = response.headers.get("access-control-allow-origin");
    return route.fulfill({
      status: response.status,
      headers: cors ? { "access-control-allow-origin": cors } : {},
      json: answer,
    });
  });
}

/** The sample feed from `served`, so the tests don't depend on the docs site. */
export function previewSampleFrom(target: Page | BrowserContext, served: ServedFeed) {
  return previewAs(target, SAMPLE_FEED_URL, served);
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
