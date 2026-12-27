import { readFileSync } from "node:fs";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { createClient } from "@aws-amplifygen3/backend-client-js";
import { revision } from "@notablia/feed";
import { type BrowserContext, expect, type Page } from "@playwright/test";
import { COMMON_FEEDS_URL } from "../common-feeds";
import { messages } from "../src/messages/en";
import { openAdd, sectionLink } from "./home";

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

/** A common feed as the docs site publishes it (CF-1), read from docs/feeds/<slug>/learn.json. */
export interface CommonFeed {
  /** Its address on the docs site. */
  url: string;
  /** The file, as the docs site serves it. */
  body: string;
  title: string;
  items: { policy: string }[];
  /** Its items by policy, as the preview counts them (SRC-6). */
  policies: Record<string, number>;
}

function commonFeed(slug: string): CommonFeed {
  const body = readFileSync(
    new URL(`../../../docs/feeds/${slug}/learn.json`, import.meta.url),
    "utf8",
  );
  const { source, items } = JSON.parse(body) as {
    source: { title: string };
    items: CommonFeed["items"];
  };
  const policies: Record<string, number> = {};
  for (const { policy } of items) policies[policy] = (policies[policy] ?? 0) + 1;
  return {
    url: `${COMMON_FEEDS_URL}${slug}/learn.json`,
    body,
    title: source.title,
    items,
    policies,
  };
}

/** The sample feed, a short course (feed-format.md, "The sample feed"). */
export const SAMPLE = commonFeed("how-notablia-works");

/** A common feed without lessons, so its concepts are new items from the start (CRS-4). */
export const SCIENCE = commonFeed("learning-science-basics");

/**
 * Sends the app's previews of `address` to `served` instead: the source
 * function fetches the copy this test serves, and the preview and the
 * subscriptions the app reads show `address` as the app asked for it, so a
 * common feed is "Added" in the catalog (CF-4).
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
  await target.route(
    (url) => url.pathname.endsWith("/subscriptions"),
    async (route) => {
      const request = route.request();
      if (request.method() !== "GET") return route.continue();
      // Node's fetch, as above.
      const response = await fetch(request.url(), { headers: await request.allHeaders() });
      const body = await response.text();
      return route.fulfill({
        status: response.status,
        headers: Object.fromEntries(response.headers),
        body: body.replaceAll(JSON.stringify(served.url), JSON.stringify(address)),
      });
    },
  );
}

/**
 * Opens the preview from the first day's catalog (HOME-17) or the Add panel (CF-5, CF-7).
 */
export async function openCommonFeed(page: Page, feed: CommonFeed) {
  const firstDay = page.getByRole("heading", { name: messages.home.firstDay });
  await expect(firstDay.or(sectionLink(page, "library"))).toBeVisible();
  if (await firstDay.isVisible()) {
    await page
      .getByRole("listitem")
      .filter({ has: page.getByRole("heading", { name: feed.title, exact: true }) })
      .getByRole("button")
      .click();
    return;
  }
  await openAdd(page);
  await catalogFeed(page, feed).click();
}

export const catalogFeed = (page: Page, feed: CommonFeed) =>
  page
    .getByRole("dialog", { name: messages.addSource.title })
    .getByRole("button")
    .filter({ has: page.getByText(feed.title, { exact: true }) });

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
