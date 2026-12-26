import { READER, revision, type VersionItem } from "@notablia/feed";
import { describe, expect, it } from "vitest";
import {
  CHECK_BATCH,
  CHECK_EVERY_SECONDS,
  CHECK_FETCH_BUDGET_MS,
  checkSources,
  type FetchFeed,
  type HandlerDeps,
  handleRequest,
  type Store,
  TIMEOUT_MS,
  type UpdateCounts,
  type Validators,
  type VersionToStore,
} from "../src/index.ts";
import { NO_AGENTS, NO_MCP, NO_MEDIA } from "./stores.ts";

type Concept = { id: string; term: string; body: string; policy?: string };

async function feedBody(items: Concept[], title = "Notes") {
  return JSON.stringify({
    format: 1,
    source: { title, language: "en" },
    items: await Promise.all(
      items.map(async ({ id, term, body, policy = "memorize" }) => {
        const item = { kind: "concept", id, policy, term, body };
        return { ...item, revision: await revision(item) };
      }),
    ),
  });
}

/** A backend in memory: feeds, versions and one user's subscriptions. */
function memoryStore() {
  const feeds = new Map<
    string,
    {
      url: string;
      validators: Validators;
      due: boolean;
      newest: string | null;
      error?: string | null;
    }
  >();
  const versions = new Map<string, VersionItem[]>();
  const stored: VersionToStore[] = [];
  const subscriptions: Array<{ id: string; feedId: string; accepted: string; auto: boolean }> = [];
  const accepts: Array<{ id: string; from: string; to: string; counts: UpdateCounts | null }> = [];
  const fetches: Array<{ feedId: string; error: string | null }> = [];
  const calls = { cleanups: 0, batches: 0 };
  /** When each user's last check began, in seconds on a clock the test moves (UPD-24). */
  const clock = { seconds: 0 };
  const checks = new Map<string, number>();

  const toItems = (version: VersionToStore): VersionItem[] =>
    version.items.map((item) => ({
      id: item.item_id,
      kind: item.kind,
      policy: item.policy,
      revision: item.revision,
      content: item.content,
    }));

  const store: Store = {
    ...NO_AGENTS,
    ...NO_MEDIA,
    recordPreview: async () => true,
    async recordCheck(userId, seconds) {
      const last = checks.get(userId);
      if (last !== undefined && clock.seconds - last < seconds) return false;
      checks.set(userId, clock.seconds);
      return true;
    },
    isSubscribed: async () => false,
    hostedSources: async () => [],
    async storeVersion(version) {
      stored.push(version);
      const feedId =
        [...feeds].find(([, feed]) => feed.url === version.url)?.[0] ?? `f:${version.url}`;
      const versionId = `v:${version.contentHash}`;
      versions.set(versionId, toItems(version));
      const feed = feeds.get(feedId);
      if (feed) {
        feed.newest = versionId;
        feed.validators = version.validators;
        feed.error = null;
      }
      return { feedId, versionId };
    },
    async deleteUnusedFeedData() {
      calls.cleanups++;
    },
    async feedsToCheck(_userId, reader, limit) {
      expect(reader).toBe(READER);
      calls.batches++;
      const due = [...feeds].filter(([, feed]) => feed.due).slice(0, limit);
      for (const [, feed] of due) feed.due = false;
      return due.map(([feedId, feed]) => ({ feedId, url: feed.url, validators: feed.validators }));
    },
    async recordFetch(feedId, error) {
      fetches.push({ feedId, error });
      const feed = feeds.get(feedId);
      if (feed) feed.error = error;
    },
    async pendingSubscriptions() {
      return subscriptions.flatMap((subscription) => {
        const newest = feeds.get(subscription.feedId)?.newest;
        if (!newest || newest === subscription.accepted) return [];
        return [
          {
            subscriptionId: subscription.id,
            autoUpdate: subscription.auto,
            acceptedVersionId: subscription.accepted,
            newestVersionId: newest,
          },
        ];
      });
    },
    async versionItems(versionId) {
      const items = versions.get(versionId);
      if (!items) throw new Error(`no version ${versionId}`);
      return items;
    },
    async acceptVersion(id, from, to, counts) {
      const subscription = subscriptions.find((s) => s.id === id);
      if (!subscription || subscription.accepted !== from) return false;
      subscription.accepted = to;
      accepts.push({ id, from, to, counts });
      return true;
    },
  };

  /** A feed the user subscribes to, with the version they accepted, due for a check. */
  async function subscribe(name: string, items: Concept[], options: { auto?: boolean } = {}) {
    const url = `https://${name}.example/learn.json`;
    const feedId = `f:${url}`;
    const feed = {
      url,
      validators: { etag: `"${name}-1"`, lastModified: null },
      due: true,
      newest: null as string | null,
    };
    feeds.set(feedId, feed);
    // Stored as a preview would: read the same way, accepted by the subscription.
    const accepted = `v:accepted-${name}`;
    const item = (concept: Concept) => ({
      id: concept.id,
      kind: "concept",
      policy: concept.policy ?? "memorize",
      revision: `sha256:${concept.id}:${concept.term}:${concept.body}`,
      content: { term: concept.term, body: concept.body },
    });
    versions.set(accepted, items.map(item));
    feed.newest = accepted;
    subscriptions.push({ id: `s:${name}`, feedId, accepted, auto: options.auto ?? false });
    return { url, feedId, accepted };
  }

  return {
    store,
    feeds,
    versions,
    stored,
    subscriptions,
    accepts,
    fetches,
    calls,
    clock,
    subscribe,
  };
}

/** Serves each URL's body, or a failure, and records the validators each fetch sent. */
function server(answers: Record<string, string | Awaited<ReturnType<FetchFeed>>>) {
  const sent: Array<{ url: string; validators: Validators | undefined }> = [];
  const fetchFeed: FetchFeed = async (url, validators) => {
    sent.push({ url: url.href, validators });
    const answer = answers[url.href];
    if (answer === undefined)
      return { ok: false, kind: "not-reachable", reason: "The server can't be found." };
    if (typeof answer !== "string") return answer;
    return { ok: true, body: answer, url, validators: { etag: '"new"', lastModified: null } };
  };
  return { fetchFeed, sent };
}

const silentLog = () => {};

describe("UPD-2: which feeds a check fetches", () => {
  it("fetches every due feed, a batch at a time, until none is left", async () => {
    const memory = memoryStore();
    const names = Array.from({ length: CHECK_BATCH * 2 + 1 }, (_, i) => `feed${i}`);
    for (const name of names) await memory.subscribe(name, []);
    const { fetchFeed, sent } = server({});
    const summary = await checkSources("u1", { store: memory.store, fetchFeed, log: silentLog });
    expect(sent).toHaveLength(names.length);
    expect(summary.fetched).toBe(names.length);
    // Three batches, and a fourth that finds nothing.
    expect(memory.calls.batches).toBe(4);
  });

  it("starts a batch only while a whole fetch still fits in its time, and leaves the rest due", async () => {
    for (const [batchMs, batches] of [
      [6_000, 2],
      [11_000, 1],
    ] as const) {
      const memory = memoryStore();
      for (let i = 0; i < CHECK_BATCH * 3; i++) await memory.subscribe(`feed${i}`, []);
      // Each batch takes `batchMs`: the clock reads the batches started so far.
      const summary = await checkSources("u1", {
        store: memory.store,
        fetchFeed: server({}).fetchFeed,
        now: () => memory.calls.batches * batchMs,
        log: silentLog,
      });
      expect(CHECK_FETCH_BUDGET_MS - TIMEOUT_MS).toBe(10_000);
      expect(summary.fetched, `${batchMs} ms a batch`).toBe(CHECK_BATCH * batches);
      expect([...memory.feeds.values()].filter((feed) => feed.due)).toHaveLength(
        CHECK_BATCH * (3 - batches),
      );
    }
  });
});

describe("UPD-3, UPD-4: what a fetch records", () => {
  it("sends the last fetch's validators, and records a 304 as unchanged", async () => {
    const memory = memoryStore();
    const { url, feedId } = await memory.subscribe("same", []);
    const { fetchFeed, sent } = server({ [url]: { ok: true, notModified: true } });
    const summary = await checkSources("u1", { store: memory.store, fetchFeed, log: silentLog });
    expect(sent).toEqual([{ url, validators: { etag: '"same-1"', lastModified: null } }]);
    expect(memory.fetches).toEqual([{ feedId, error: null }]);
    expect(memory.stored).toEqual([]);
    expect(summary).toMatchObject({ fetched: 1, unchanged: 1 });
  });

  it("stores a changed feed under its stored URL, with the new validators", async () => {
    const memory = memoryStore();
    const { url } = await memory.subscribe("changed", []);
    const { fetchFeed } = server({
      [url]: await feedBody([{ id: "a", term: "A", body: "Alpha" }]),
    });
    await checkSources("u1", { store: memory.store, fetchFeed, log: silentLog });
    expect(memory.stored).toHaveLength(1);
    expect(memory.stored[0]).toMatchObject({
      url,
      reader: READER,
      validators: { etag: '"new"', lastModified: null },
    });
  });

  it("records why a feed failed, as the error code and its detail", async () => {
    const memory = memoryStore();
    const gone = await memory.subscribe("gone", []);
    const broken = await memory.subscribe("broken", []);
    const big = await memory.subscribe("big", []);
    const notFeed = await memory.subscribe("page", []);
    const { fetchFeed } = server({
      [gone.url]: {
        ok: false,
        kind: "not-reachable",
        reason: "The server answered 404 Not Found.",
      },
      [broken.url]: JSON.stringify({
        format: 1,
        source: { title: "Broken", language: "en" },
        items: [{}],
      }),
      [big.url]: { ok: false, kind: "too-big" },
      [notFeed.url]: "<html></html>",
    });
    const summary = await checkSources("u1", { store: memory.store, fetchFeed, log: silentLog });
    const errors = Object.fromEntries(
      memory.fetches.map(({ feedId, error }) => [feedId, JSON.parse(error ?? "null")]),
    );
    expect(errors[gone.feedId]).toEqual({
      error: "not-reachable",
      detail: "The server answered 404 Not Found.",
    });
    expect(errors[broken.feedId]).toMatchObject({ error: "invalid", detail: expect.any(String) });
    expect(errors[big.feedId]).toEqual({ error: "too-big" });
    expect(errors[notFeed.feedId]).toEqual({ error: "not-a-feed" });
    expect(summary).toMatchObject({ fetched: 4, failed: 4, stored: 0 });
  });

  it("goes on with the other feeds when one of them can't be stored", async () => {
    const memory = memoryStore();
    const first = await memory.subscribe("first", []);
    const second = await memory.subscribe("second", []);
    const body = await feedBody([{ id: "a", term: "A", body: "Alpha" }]);
    const storeVersion = memory.store.storeVersion.bind(memory.store);
    memory.store.storeVersion = async (version) => {
      if (version.url === first.url) throw new Error("database away");
      return storeVersion(version);
    };
    const logged: string[] = [];
    const { fetchFeed } = server({ [first.url]: body, [second.url]: body });
    const summary = await checkSources("u1", {
      store: memory.store,
      fetchFeed,
      log: (message) => logged.push(message),
    });
    expect(memory.stored.map((version) => version.url)).toEqual([second.url]);
    expect(summary.stored).toBe(1);
    expect(logged).toEqual([`checking ${first.url} failed`]);
  });
});

describe("UPD-6, UPD-17: what a check accepts", () => {
  const a = { id: "a", term: "A", body: "Alpha" };
  const b = { id: "b", term: "B", body: "Beta" };

  it("accepts a version with nothing to review, recording no update", async () => {
    const memory = memoryStore();
    const { url } = await memory.subscribe("reordered", [a, b]);
    // The same items in another order, under a new title: a new version, nothing to review.
    const { fetchFeed } = server({ [url]: await feedBody([b, a], "Renamed") });
    // The accepted copy's revisions are computed the same way as the new version's.
    const accepted = memory.versions.get("v:accepted-reordered") ?? [];
    for (const item of accepted) {
      // A revision covers the kind's content only (FEED-6).
      item.revision = await revision({ kind: "concept", ...item.content });
    }
    const summary = await checkSources("u1", { store: memory.store, fetchFeed, log: silentLog });
    expect(memory.accepts).toEqual([
      {
        id: "s:reordered",
        from: "v:accepted-reordered",
        to: expect.stringMatching(/^v:/),
        counts: null,
      },
    ]);
    expect(summary.accepted).toBe(1);
  });

  it("leaves a version with changes for the user to review", async () => {
    const memory = memoryStore();
    const { url } = await memory.subscribe("asks", [a]);
    const { fetchFeed } = server({ [url]: await feedBody([a, b]) });
    const summary = await checkSources("u1", { store: memory.store, fetchFeed, log: silentLog });
    expect(memory.accepts).toEqual([]);
    expect(summary.accepted).toBe(0);
  });

  it("accepts every version of a source that updates automatically, with its counts", async () => {
    const memory = memoryStore();
    const { url } = await memory.subscribe(
      "auto",
      [a, { id: "gone", term: "Gone", body: "Away" }],
      {
        auto: true,
      },
    );
    const { fetchFeed } = server({
      [url]: await feedBody([{ ...a, body: "Alpha, rewritten" }, b]),
    });
    await checkSources("u1", { store: memory.store, fetchFeed, log: silentLog });
    expect(memory.accepts).toEqual([
      {
        id: "s:auto",
        from: "v:accepted-auto",
        to: expect.stringMatching(/^v:/),
        counts: { added: 1, changed: 1, removed: 1 },
      },
    ]);
  });

  it("accepts versions found by an earlier check too", async () => {
    const memory = memoryStore();
    const { feedId } = await memory.subscribe("earlier", [a], { auto: true });
    memory.versions.set("v:earlier-newer", [
      {
        id: "b",
        kind: "concept",
        policy: "memorize",
        revision: "sha256:b",
        content: { term: "B", body: "Beta" },
      },
    ]);
    const feed = memory.feeds.get(feedId);
    if (feed) {
      feed.newest = "v:earlier-newer";
      feed.due = false;
    }
    await checkSources("u1", {
      store: memory.store,
      fetchFeed: server({}).fetchFeed,
      log: silentLog,
    });
    expect(memory.accepts.map((accept) => accept.to)).toEqual(["v:earlier-newer"]);
  });

  it("counts nothing when another device accepted first", async () => {
    const memory = memoryStore();
    const { url } = await memory.subscribe("raced", [a], { auto: true });
    memory.store.acceptVersion = async () => false;
    const { fetchFeed } = server({ [url]: await feedBody([a, b]) });
    const summary = await checkSources("u1", { store: memory.store, fetchFeed, log: silentLog });
    expect(summary.accepted).toBe(0);
  });
});

describe("DATA-7: cleaning up after a check", () => {
  it("deletes unused feed data once per check, and a failure there fails nothing", async () => {
    const memory = memoryStore();
    await checkSources("u1", {
      store: memory.store,
      fetchFeed: server({}).fetchFeed,
      log: silentLog,
    });
    expect(memory.calls.cleanups).toBe(1);

    const logged: string[] = [];
    memory.store.deleteUnusedFeedData = async () => {
      throw new Error("database away");
    };
    await checkSources("u1", {
      store: memory.store,
      fetchFeed: server({}).fetchFeed,
      log: (message) => logged.push(message),
    });
    expect(logged).toEqual(["deleting unused feed data failed"]);
  });
});

describe("POST /check", () => {
  function deps(
    store: Store,
    users: Record<string, string> = { "Bearer good": "u1" },
  ): HandlerDeps {
    return {
      mcp: NO_MCP,
      verifier: {
        verify: async (authorization) => {
          const userId = authorization ? users[authorization] : undefined;
          return userId
            ? { userId, backend: "https://prod--notablia.backend.amplify.app" }
            : undefined;
        },
      },
      storeFor: () => store,
      fetchFeed: server({}).fetchFeed,
      log: silentLog,
    };
  }

  const request = (authorization?: string) =>
    new Request("https://sources.example/check", {
      method: "POST",
      headers: authorization ? { authorization } : {},
    });

  it("checks the caller's sources and answers 204", async () => {
    const memory = memoryStore();
    await memory.subscribe("one", []);
    const response = await handleRequest(request("Bearer good"), deps(memory.store));
    expect(response.status).toBe(204);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(memory.fetches).toHaveLength(1);
  });

  it("UPD-24: answers 429 within a minute of the caller's last check, and checks nothing", async () => {
    const memory = memoryStore();
    await memory.subscribe("one", []);
    const users = { "Bearer good": "u1", "Bearer other": "u2" };
    const ask = (authorization: string) =>
      handleRequest(request(authorization), deps(memory.store, users));

    expect((await ask("Bearer good")).status).toBe(204);
    const batches = memory.calls.batches;
    memory.clock.seconds = CHECK_EVERY_SECONDS - 1;
    const limited = await ask("Bearer good");
    expect(limited.status).toBe(429);
    expect(await limited.json()).toEqual({ error: "rate-limited" });
    expect(memory.calls.batches).toBe(batches);

    // Another user isn't limited by the first one's checks.
    expect((await ask("Bearer other")).status).toBe(204);
    memory.clock.seconds = CHECK_EVERY_SECONDS;
    expect((await ask("Bearer good")).status).toBe(204);
  });

  it("SRC-1: answers 401 without a valid token, and checks nothing", async () => {
    const memory = memoryStore();
    await memory.subscribe("one", []);
    const response = await handleRequest(request("Bearer bad"), deps(memory.store));
    expect(response.status).toBe(401);
    expect(memory.calls.batches).toBe(0);
  });

  it("answers 500 when the store can't be reached, without details", async () => {
    const memory = memoryStore();
    memory.store.feedsToCheck = async () => {
      throw new Error("secret detail");
    };
    const response = await handleRequest(request("Bearer good"), deps(memory.store));
    expect(response.status).toBe(500);
    expect(await response.json()).toEqual({ error: "failed" });
  });

  it("answers 405 to anything but POST", async () => {
    const memory = memoryStore();
    const response = await handleRequest(
      new Request("https://sources.example/check", { method: "GET" }),
      deps(memory.store),
    );
    expect(response.status).toBe(405);
  });
});
