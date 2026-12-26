import { READER, revision } from "@notablia/feed";
import { describe, expect, it } from "vitest";
import {
  type FetchResult,
  type HandlerDeps,
  handleRequest,
  PREVIEWS_PER_HOUR,
  previewSource,
  type Store,
  type VersionToStore,
} from "../src/index.ts";
import { NO_AGENTS, NO_MCP, NO_MEDIA } from "./stores.ts";

function memoryStore() {
  const previews = new Map<string, number>();
  const versions: VersionToStore[] = [];
  const subscribed = new Set<string>();
  const cleanups = { count: 0 };
  const store: Store = {
    ...NO_AGENTS,
    ...NO_MEDIA,
    recordCheck: async () => true,
    async recordPreview(userId, limit) {
      const count = previews.get(userId) ?? 0;
      if (count >= limit) return false;
      previews.set(userId, count + 1);
      return true;
    },
    async storeVersion(version) {
      versions.push(version);
      return { feedId: `feed:${version.url}`, versionId: `version:${version.contentHash}` };
    },
    async isSubscribed(userId, feedId) {
      return subscribed.has(`${userId} ${feedId}`);
    },
    hostedSources: async () => [],
    async deleteUnusedFeedData() {
      cleanups.count++;
    },
    // A preview never checks for updates.
    feedsToCheck: async () => [],
    recordFetch: async () => {},
    pendingSubscriptions: async () => [],
    versionItems: async () => [],
    acceptVersion: async () => false,
  };
  return { store, versions, subscribed, previews, cleanups };
}

async function feedBody(extra: Record<string, unknown> = {}) {
  const item = { kind: "concept", id: "a", policy: "memorize", term: "Term", body: "Body" };
  return JSON.stringify({
    format: 1,
    source: { title: "Notes", language: "en", author: "Ada" },
    items: [
      { ...item, revision: await revision(item) },
      { kind: "poster", id: "later", policy: "memorize", revision: `sha256:${"0".repeat(64)}` },
    ],
    ...extra,
  });
}

const served =
  (body: string): ((url: URL) => Promise<FetchResult>) =>
  async (url) => ({
    ok: true,
    body,
    url,
    validators: { etag: '"e1"', lastModified: null },
  });

const URL_TEXT = "https://Example.com/learn.json#x";

describe("previewing a source", () => {
  it("SRC-6: counts the learnable items by policy", async () => {
    const concept = (id: string, policy: string) => ({
      kind: "concept",
      id,
      policy,
      term: id,
      body: "Body",
    });
    const quote = {
      kind: "quote",
      id: "q",
      policy: "resurface",
      text: "Text",
      work: { type: "book", title: "Book", author: "Ada" },
    };
    const items = [
      concept("a", "memorize"),
      concept("b", "reference"),
      concept("c", "reference"),
      quote,
    ];
    const body = JSON.stringify({
      format: 1,
      source: { title: "Notes", language: "en" },
      items: await Promise.all(
        items.map(async (item) => ({ ...item, revision: await revision(item) })),
      ),
    });
    const result = await previewSource("u1", URL_TEXT, {
      store: memoryStore().store,
      fetchFeed: served(body),
    });
    expect(result).toMatchObject({
      ok: true,
      itemCount: 4,
      policyCounts: { memorize: 1, reference: 2, resurface: 1 },
      skippedCount: 0,
    });
  });

  it("SRC-6, SRC-7, SRC-8: stores the version under the normalized URL and describes it", async () => {
    const { store, versions } = memoryStore();
    const result = await previewSource("u1", URL_TEXT, {
      store,
      fetchFeed: served(await feedBody()),
    });
    expect(result).toMatchObject({
      ok: true,
      url: "https://example.com/learn.json",
      title: "Notes",
      author: "Ada",
      homepage: null,
      description: null,
      license: null,
      credits: null,
      itemCount: 1,
      policyCounts: { memorize: 1 },
      skippedCount: 1,
      alreadySubscribed: false,
    });
    expect(versions).toHaveLength(1);
    expect(versions[0]?.items).toEqual([
      expect.objectContaining({ item_id: "a", position: 0, kind: "concept", policy: "memorize" }),
    ]);
  });

  it("SRC-6, FEED-14, FEED-15: describes the source's description, license and credits", async () => {
    const { store, versions } = memoryStore();
    const source = {
      title: "Web security basics",
      language: "en",
      description: "The ten most critical risks to web applications.",
      license: "CC-BY-SA-4.0",
      credits: [
        {
          title: "OWASP Top 10:2021",
          author: "OWASP Foundation",
          url: "https://owasp.org/Top10/",
          license: "CC-BY-SA-4.0",
        },
      ],
    };
    const result = await previewSource("u1", URL_TEXT, {
      store,
      fetchFeed: served(await feedBody({ source })),
    });
    expect(result).toMatchObject({
      ok: true,
      description: source.description,
      license: "CC-BY-SA-4.0",
      credits: source.credits,
    });
    expect(versions[0]).toMatchObject({
      description: source.description,
      license: "CC-BY-SA-4.0",
      credits: source.credits,
    });
  });

  it("UPD-3, DATA-7: stores the fetch's validators, and deletes unused feed data afterwards", async () => {
    const { store, versions, cleanups } = memoryStore();
    await previewSource("u1", URL_TEXT, { store, fetchFeed: served(await feedBody()) });
    expect(versions[0]?.validators).toEqual({ etag: '"e1"', lastModified: null });
    expect(cleanups.count).toBe(1);
  });

  it("DATA-7: a failed cleanup doesn't fail the preview", async () => {
    const { store } = memoryStore();
    const logged: string[] = [];
    store.deleteUnusedFeedData = async () => {
      throw new Error("database away");
    };
    const result = await previewSource("u1", URL_TEXT, {
      store,
      fetchFeed: served(await feedBody()),
      log: (message) => logged.push(message),
    });
    expect(result.ok).toBe(true);
    expect(logged).toEqual(["deleting unused feed data failed"]);
  });

  it("KIND-3, DATA-5: stores each kind's content and the reader that read the feed", async () => {
    const { store, versions } = memoryStore();
    const quote = {
      kind: "quote",
      id: "q",
      policy: "resurface",
      text: "As the art of reading (after a certain stage in one's education) is the art of skipping, so the art of being wise is the art of knowing what to overlook.",
      work: {
        type: "book" as const,
        title: "The Principles of Psychology",
        author: "William James",
      },
      "x-page": 369,
    };
    const body = await feedBody({
      items: [{ ...quote, url: "https://example.com/q", revision: await revision(quote) }],
    });
    await previewSource("u1", URL_TEXT, { store, fetchFeed: served(body) });
    expect(versions[0]?.reader).toBe(READER);
    expect(versions[0]?.items).toEqual([
      {
        item_id: "q",
        position: 0,
        revision: await revision(quote),
        kind: "quote",
        content: {
          text: quote.text,
          work: { type: "book", title: "The Principles of Psychology", author: "William James" },
        },
        policy: "resurface",
        url: "https://example.com/q",
      },
    ]);
  });

  it("SRC-14: says when the user already has the source", async () => {
    const { store, subscribed } = memoryStore();
    subscribed.add("u1 feed:https://example.com/learn.json");
    const result = await previewSource("u1", URL_TEXT, {
      store,
      fetchFeed: served(await feedBody()),
    });
    expect(result.ok && result.alreadySubscribed).toBe(true);
  });

  it("SRC-12: refuses an address it can't fetch, before counting it", async () => {
    const { store, previews } = memoryStore();
    const result = await previewSource("u1", "http://example.com/learn.json", {
      store,
      fetchFeed: served("{}"),
    });
    expect(result).toEqual({ ok: false, error: "invalid-url" });
    expect(previews.size).toBe(0);
  });

  it("SRC-5: refuses the 31st preview in an hour", async () => {
    const { store } = memoryStore();
    const deps = { store, fetchFeed: served(await feedBody()) };
    for (let i = 0; i < PREVIEWS_PER_HOUR; i++) {
      expect((await previewSource("u1", URL_TEXT, deps)).ok).toBe(true);
    }
    expect(await previewSource("u1", URL_TEXT, deps)).toEqual({
      ok: false,
      error: "rate-limited",
    });
    expect((await previewSource("u2", URL_TEXT, deps)).ok).toBe(true);
  });

  it("SRC-13: passes on why the feed couldn't be reached", async () => {
    const { store } = memoryStore();
    const result = await previewSource("u1", URL_TEXT, {
      store,
      fetchFeed: async () => ({
        ok: false,
        kind: "not-reachable",
        reason: "The server answered 404 Not Found.",
      }),
    });
    expect(result).toEqual({
      ok: false,
      error: "not-reachable",
      detail: "The server answered 404 Not Found.",
    });
  });

  it("SRC-15: says when the address isn't a feed", async () => {
    const { store } = memoryStore();
    for (const body of ["<html></html>", '{"hello":"world"}']) {
      expect(await previewSource("u1", URL_TEXT, { store, fetchFeed: served(body) })).toEqual({
        ok: false,
        error: "not-a-feed",
      });
    }
  });

  it("SRC-15: names what is wrong with an invalid feed", async () => {
    const { store, versions } = memoryStore();
    const result = await previewSource("u1", URL_TEXT, {
      store,
      fetchFeed: served(JSON.stringify({ format: 1, source: { title: "Notes" }, items: [] })),
    });
    expect(result).toMatchObject({ ok: false, error: "invalid" });
    expect(!result.ok && "detail" in result && result.detail.length > 0).toBe(true);
    expect(versions).toHaveLength(0);
  });

  it("SRC-16: says when the feed needs a newer notablia", async () => {
    const { store } = memoryStore();
    const result = await previewSource("u1", URL_TEXT, {
      store,
      fetchFeed: served(await feedBody({ format: 2 })),
    });
    expect(result).toEqual({ ok: false, error: "newer-format" });
  });

  it("SRC-17: says when the feed is too big", async () => {
    const { store } = memoryStore();
    const result = await previewSource("u1", URL_TEXT, {
      store,
      fetchFeed: async () => ({ ok: false, kind: "too-big" }),
    });
    expect(result).toEqual({ ok: false, error: "too-big" });
  });

  it("reads a feed that starts with a byte order mark", async () => {
    const { store } = memoryStore();
    const result = await previewSource("u1", URL_TEXT, {
      store,
      fetchFeed: served(`﻿${await feedBody()}`),
    });
    expect(result.ok).toBe(true);
  });
});

describe("the HTTP interface", () => {
  const caller = { userId: "u1", backend: "https://backend.example" };
  const deps = async (overrides: Partial<HandlerDeps> = {}): Promise<HandlerDeps> => ({
    mcp: NO_MCP,
    verifier: {
      verify: async (header) => (header === "Bearer good" ? caller : undefined),
    },
    storeFor: () => memoryStore().store,
    fetchFeed: served(await feedBody()),
    log: () => {},
    ...overrides,
  });
  const post = (body: unknown, authorization = "Bearer good") =>
    new Request("https://sources.example/preview", {
      method: "POST",
      headers: { authorization, "content-type": "application/json" },
      body: typeof body === "string" ? body : JSON.stringify(body),
    });

  it("answers 200 with the preview", async () => {
    const response = await handleRequest(post({ url: URL_TEXT }), await deps());
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ title: "Notes", itemCount: 1 });
  });

  it("SRC-1: answers 401 without a valid token", async () => {
    const response = await handleRequest(post({ url: URL_TEXT }, "Bearer bad"), await deps());
    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({ error: "unauthorized" });
  });

  it("writes to the backend that issued the token", async () => {
    const asked: string[] = [];
    await handleRequest(
      post({ url: URL_TEXT }),
      await deps({
        storeFor: (backend) => {
          asked.push(backend);
          return memoryStore().store;
        },
      }),
    );
    expect(asked).toEqual([caller.backend]);
  });

  it("answers 400, 422 and 429 with the error code", async () => {
    expect((await handleRequest(post({ url: "nope" }), await deps())).status).toBe(400);
    expect((await handleRequest(post("not json"), await deps())).status).toBe(400);
    const notFeed = await handleRequest(
      post({ url: URL_TEXT }),
      await deps({ fetchFeed: served("[]") }),
    );
    expect(notFeed.status).toBe(422);
    expect(await notFeed.json()).toEqual({ error: "not-a-feed" });
    const full = await handleRequest(
      post({ url: URL_TEXT }),
      await deps({
        storeFor: () => ({ ...memoryStore().store, recordPreview: async () => false }),
      }),
    );
    expect(full.status).toBe(429);
  });

  it("SRC-19: answers 500 when storing fails, without details", async () => {
    const response = await handleRequest(
      post({ url: URL_TEXT }),
      await deps({
        storeFor: () => ({
          ...memoryStore().store,
          storeVersion: async () => {
            throw new Error("database down: secret detail");
          },
        }),
      }),
    );
    expect(response.status).toBe(500);
    expect(await response.text()).not.toContain("secret");
  });

  it("answers the app's origins with CORS headers, and no one else", async () => {
    const withOrigins = await deps({
      isAllowedOrigin: (origin) => origin === "https://app.example",
    });
    const preflight = await handleRequest(
      new Request("https://sources.example/preview", {
        method: "OPTIONS",
        headers: { origin: "https://app.example" },
      }),
      withOrigins,
    );
    expect(preflight.status).toBe(204);
    expect(preflight.headers.get("access-control-allow-origin")).toBe("https://app.example");
    expect(preflight.headers.get("access-control-allow-headers")).toContain("authorization");

    const fromApp = post({ url: URL_TEXT });
    fromApp.headers.set("origin", "https://app.example");
    const answered = await handleRequest(fromApp, withOrigins);
    expect(answered.headers.get("access-control-allow-origin")).toBe("https://app.example");

    const fromElsewhere = post({ url: URL_TEXT });
    fromElsewhere.headers.set("origin", "https://evil.example");
    const refused = await handleRequest(fromElsewhere, withOrigins);
    expect(refused.headers.get("access-control-allow-origin")).toBeNull();
    expect(refused.headers.get("vary")).toContain("origin");
  });

  it("answers 404 and 405 for other paths and methods", async () => {
    expect((await handleRequest(new Request("https://s.example/other"), await deps())).status).toBe(
      404,
    );
    expect(
      (await handleRequest(new Request("https://s.example/preview"), await deps())).status,
    ).toBe(405);
  });
});
