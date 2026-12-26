import { gzipSync } from "node:zlib";
import type { VersionItem } from "@notablia/feed";
import { describe, expect, it } from "vitest";
import {
  addFile,
  type HandlerDeps,
  type HostedSource,
  handleRequest,
  MAX_BYTES,
  MAX_HOSTED_SOURCES,
  PREVIEWS_PER_HOUR,
  type Store,
  type VersionToStore,
} from "../src/index.ts";
import { hostedSource, NO_AGENTS, NO_MCP, NO_MEDIA } from "./stores.ts";

const USER = "u1";

/** A store in memory, with the user's sources from files and the items of their versions. */
function memoryStore(hosted: HostedSource[] = [], items = new Map<string, VersionItem[]>()) {
  const previews = { count: 0 };
  const stored: VersionToStore[] = [];
  const accepted: Array<[string, string, string]> = [];
  const events: string[] = [];
  const store: Store = {
    ...NO_AGENTS,
    ...NO_MEDIA,
    async recordPreview(_userId, limit) {
      if (previews.count >= limit) return false;
      previews.count++;
      return true;
    },
    async storeVersion(version) {
      stored.push(version);
      events.push("store");
      const versionId = `version:${version.contentHash}`;
      items.set(
        versionId,
        version.items.map((item) => ({
          id: item.item_id,
          kind: item.kind,
          policy: item.policy,
          revision: item.revision,
          content: item.content,
        })),
      );
      return { feedId: version.feedId ?? `feed:${stored.length}`, versionId };
    },
    isSubscribed: async () => false,
    hostedSources: async () => hosted,
    async deleteUnusedFeedData() {
      events.push("cleanup");
    },
    recordCheck: async () => true,
    feedsToCheck: async () => [],
    recordFetch: async () => {},
    pendingSubscriptions: async () => [],
    versionItems: async (versionId) => items.get(versionId) ?? [],
    async acceptVersion(subscriptionId, from, to) {
      accepted.push([subscriptionId, from, to]);
      events.push("accept");
      return true;
    },
  };
  return { store, previews, stored, accepted, events, items };
}

/** A course an agent wrote: no revisions (HOST-3). */
function file(overrides: Record<string, unknown> = {}, terms = ["Edo", "Ukiyo-e"]) {
  return {
    format: 1,
    source: { title: "Hokusai", author: "Claude", language: "en" },
    items: terms.map((term) => ({
      id: term.toLowerCase(),
      kind: "concept",
      policy: "memorize",
      term,
      body: `About ${term}.`,
    })),
    ...overrides,
  };
}

const gz = (json: unknown) => new Uint8Array(gzipSync(JSON.stringify(json)));

/** The hosted source a first file became, with its items, as the store has it. */
async function hostedFrom(json: unknown) {
  const first = memoryStore();
  const result = await addFile(USER, gz(json), null, { store: first.store });
  if (!result.ok) throw new Error(`expected a preview, got ${result.error}`);
  const contentHash = first.stored[0]?.contentHash ?? "";
  const source = hostedSource({
    acceptedVersionId: result.versionId,
    contentHash,
    newestVersionId: result.versionId,
    newestContentHash: contentHash,
  });
  return { source, items: first.items };
}

describe("adding a file", () => {
  it("HOST-2, HOST-3, HOST-15: stores a new source for its owner, without an address, revisions filled in", async () => {
    const { store, stored, previews, events } = memoryStore();
    const result = await addFile(USER, gz(file()), null, { store });
    expect(result).toMatchObject({
      ok: true,
      url: null,
      title: "Hokusai",
      author: "Claude",
      itemCount: 2,
      policyCounts: { memorize: 2 },
      alreadySubscribed: false,
    });
    expect(result).not.toHaveProperty("accepted");
    expect(stored[0]).toMatchObject({ url: null, owner: USER });
    expect(stored[0]).not.toHaveProperty("feedId");
    expect(stored[0]?.items.map((item) => item.revision)).toEqual([
      expect.stringMatching(/^sha256:[0-9a-f]{64}$/),
      expect.stringMatching(/^sha256:[0-9a-f]{64}$/),
    ]);
    expect(previews.count).toBe(1);
    expect(events).toEqual(["store", "cleanup"]);
  });

  it("HOST-2: a body that isn't gzip, or isn't a feed once decompressed, is not a feed", async () => {
    for (const body of [
      new TextEncoder().encode(JSON.stringify(file())),
      new Uint8Array(gzipSync("Notes on Hokusai")),
      gz({ title: "Hokusai" }),
    ]) {
      const { store, stored } = memoryStore();
      expect(await addFile(USER, body, null, { store })).toEqual({
        ok: false,
        error: "not-a-feed",
      });
      expect(stored).toEqual([]);
    }
  });

  it("SRC-17: counts the 5 MB while it decompresses", async () => {
    const { store, stored, previews } = memoryStore();
    // Small compressed, over 5 MB decompressed.
    const big = file({ "x-padding": " ".repeat(MAX_BYTES) });
    const body = gz(big);
    expect(body.length).toBeLessThan(100_000);
    expect(await addFile(USER, body, null, { store })).toEqual({ ok: false, error: "too-big" });
    expect(stored).toEqual([]);
    expect(previews.count).toBe(1);
  });

  it("HOST-2, HOST-3: names what is wrong with a file, a wrong given revision too", async () => {
    const wrong = file();
    (wrong.items[0] as Record<string, unknown>).revision = `sha256:${"0".repeat(64)}`;
    const missing = file();
    delete (missing.items[1] as Record<string, unknown>).term;
    const cases: Array<[unknown, Record<string, unknown>]> = [
      [wrong, { error: "invalid", detail: "items[0].revision doesn't match the item's content." }],
      [missing, { error: "invalid", detail: "items[1].term is missing." }],
      [file({ format: 2 }), { error: "newer-format" }],
    ];
    for (const [json, expected] of cases) {
      const { store, stored } = memoryStore();
      expect(await addFile(USER, gz(json), null, { store })).toEqual({ ok: false, ...expected });
      expect(stored).toEqual([]);
    }
  });

  it("SRC-5: every file counts as a preview", async () => {
    const { store, previews, stored } = memoryStore();
    previews.count = PREVIEWS_PER_HOUR;
    expect(await addFile(USER, gz(file()), null, { store })).toEqual({
      ok: false,
      error: "rate-limited",
    });
    expect(stored).toEqual([]);
  });

  it("HOST-4: refuses a new source when the user has 50, before the file is counted", async () => {
    const hosted = Array.from({ length: MAX_HOSTED_SOURCES }, (_, index) =>
      hostedSource({
        subscriptionId: `s${index}`,
        feedId: `f${index}`,
        acceptedVersionId: `v${index}`,
        contentHash: `sha256:${index}`,
      }),
    );
    const { store, previews, stored } = memoryStore(hosted);
    expect(await addFile(USER, gz(file()), null, { store })).toEqual({
      ok: false,
      error: "too-many-files",
    });
    expect(previews.count).toBe(0);
    expect(stored).toEqual([]);
    // A new version of one of them still goes through.
    expect((await addFile(USER, gz(file()), "f3", { store })).ok).toBe(true);
  });

  it("HOST-5: a file the user already has shows that source and stores nothing", async () => {
    const { source } = await hostedFrom(file());
    const { store, stored } = memoryStore([source]);
    const result = await addFile(USER, gz(file()), null, { store });
    expect(result).toMatchObject({
      ok: true,
      feedId: "f1",
      versionId: source.acceptedVersionId,
      title: "Hokusai",
      alreadySubscribed: true,
    });
    expect(stored).toEqual([]);
    // Any other content is a new source, even with the same item IDs.
    const other = await addFile(USER, gz(file({}, ["Edo", "Ukiyo-e", "Fuji"])), null, { store });
    expect(other).toMatchObject({ ok: true, alreadySubscribed: false });
    expect(stored).toHaveLength(1);
  });
});

describe("updating a source from a file", () => {
  it("HOST-7: refuses a feed that isn't one of the user's sources from files, before counting", async () => {
    const { source } = await hostedFrom(file());
    const { store, previews, stored } = memoryStore([source]);
    expect(await addFile(USER, gz(file()), "someone-elses", { store })).toEqual({
      ok: false,
      error: "not-found",
    });
    expect(previews.count).toBe(0);
    expect(stored).toEqual([]);
  });

  it("HOST-7: stores a new version of the source, which waits for the user", async () => {
    const { source, items } = await hostedFrom(file());
    const { store, stored, accepted, events } = memoryStore([source], items);

    const result = await addFile(USER, gz(file({}, ["Edo", "Ukiyo-e", "Fuji"])), "f1", { store });
    expect(result).toMatchObject({
      ok: true,
      feedId: "f1",
      alreadySubscribed: true,
      accepted: false,
    });
    expect(stored[0]).toMatchObject({ url: null, owner: USER, feedId: "f1" });
    expect(accepted).toEqual([]);
    expect(events).toEqual(["store", "cleanup"]);
  });

  it("HOST-8: a new version with nothing to review is accepted at once, before the cleanup", async () => {
    const { source, items } = await hostedFrom(file());
    const { store, accepted, events } = memoryStore([source], items);

    const newer = file({
      source: { title: "Hokusai", author: "Claude", language: "en", description: "Now described." },
    });
    const result = await addFile(USER, gz(newer), "f1", { store });
    if (!result.ok) throw new Error(result.error);
    expect(result.accepted).toBe(true);
    expect(result.description).toBe("Now described.");
    expect(accepted).toEqual([["s1", source.acceptedVersionId, result.versionId]]);
    expect(events).toEqual(["store", "accept", "cleanup"]);
  });

  it("HOST-8: the accepted copy itself, chosen again, is up to date", async () => {
    const { source } = await hostedFrom(file());
    const { store, accepted } = memoryStore([source]);
    const result = await addFile(USER, gz(file()), "f1", { store });
    expect(result).toMatchObject({ ok: true, versionId: source.acceptedVersionId, accepted: true });
    expect(accepted).toEqual([]);
  });
});

describe("POST /file", () => {
  function deps(store: Store): HandlerDeps {
    return {
      mcp: NO_MCP,
      verifier: {
        verify: async (header) =>
          header === "Bearer good" ? { userId: USER, backend: "https://backend.test" } : undefined,
      },
      storeFor: () => store,
      fetchFeed: async () => {
        throw new Error("a file is never fetched");
      },
      log: () => {},
    };
  }

  function post(body: Uint8Array, query = "", token = "good") {
    return new Request(`https://sources.test/file${query}`, {
      method: "POST",
      headers: { authorization: `Bearer ${token}`, "content-type": "application/gzip" },
      body,
    });
  }

  it("answers 200 with the preview, without an address", async () => {
    const response = await handleRequest(post(gz(file())), deps(memoryStore().store));
    expect(response.status).toBe(200);
    const body = (await response.json()) as Record<string, unknown>;
    expect(body).toMatchObject({ url: null, title: "Hokusai" });
    expect(body).not.toHaveProperty("ok");
  });

  it("answers 401, 404, 409 and 422 with the error code", async () => {
    const full = Array.from({ length: MAX_HOSTED_SOURCES }, (_, index) =>
      hostedSource({
        subscriptionId: `s${index}`,
        feedId: `f${index}`,
        acceptedVersionId: `v${index}`,
        contentHash: `sha256:${index}`,
      }),
    );
    const cases: Array<[Request, Store, number, unknown]> = [
      [post(gz(file()), "", "bad"), memoryStore().store, 401, { error: "unauthorized" }],
      [post(gz(file()), "?feed=not-an-id"), memoryStore().store, 404, { error: "not-found" }],
      [
        post(gz(file()), "?feed=0f8fad5b-d9cb-469f-a165-70867728950e"),
        memoryStore().store,
        404,
        { error: "not-found" },
      ],
      [post(gz(file())), memoryStore(full).store, 409, { error: "too-many-files" }],
      [post(gz({ title: "x" })), memoryStore().store, 422, { error: "not-a-feed" }],
    ];
    for (const [request, store, status, body] of cases) {
      const response = await handleRequest(request, deps(store));
      expect(response.status, request.url).toBe(status);
      expect(await response.json()).toEqual(body);
    }
  });

  it("SRC-19: answers 500 when storing fails, without details", async () => {
    const { store } = memoryStore();
    store.storeVersion = async () => {
      throw new Error("secret detail");
    };
    const response = await handleRequest(post(gz(file())), deps(store));
    expect(response.status).toBe(500);
    expect(await response.json()).toEqual({ error: "failed" });
  });
});
