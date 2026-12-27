import { describe, expect, it } from "vitest";
import {
  type DataApiClient,
  dataApiStore,
  HASHES_PER_REQUEST,
  MAX_REQUEST_BYTES,
  PAGE_SIZE,
  type SelectOptions,
} from "../src/index.ts";
import { NO_FILES } from "./stores.ts";

/** A client that records each call and answers from `answer`. */
function fakeClient(answer: (call: Call) => unknown) {
  const calls: Call[] = [];
  const respond = (call: Call) => {
    calls.push(call);
    return Promise.resolve({ data: answer(call), error: null });
  };
  const client: DataApiClient = {
    rpc: (fn, args) => respond({ kind: "rpc", name: fn, args }),
    selectWhere: (table, columns, equal, options) =>
      respond({ kind: "select", name: table, columns, equal, options }),
    updateWhere: (table, values, equal) => respond({ kind: "update", name: table, values, equal }),
  };
  return { client, calls };
}

type Call = {
  kind: "rpc" | "select" | "update";
  name: string;
  args?: Record<string, unknown> | undefined;
  columns?: string | undefined;
  equal?: Record<string, string> | undefined;
  options?: SelectOptions | undefined;
  values?: Record<string, unknown> | undefined;
};

describe("the Data API store", () => {
  it("UPD-3, FEED-14, FEED-15: stores a version with the fetch's validators, its license and credits", async () => {
    const { client, calls } = fakeClient(() => [{ feed_id: "f", version_id: "v" }]);
    const ids = await dataApiStore(client, NO_FILES).storeVersion({
      url: "https://example.com/learn.json",
      contentHash: "sha256:x",
      reader: 3,
      format: 1,
      title: "Notes",
      author: null,
      homepage: null,
      language: "en",
      description: "About notes.",
      license: "CC-BY-SA-4.0",
      credits: [{ title: "OWASP Top 10:2021", license: "CC-BY-SA-4.0" }],
      skippedCount: 0,
      items: [],
      validators: { etag: '"e"', lastModified: "Sat, 12 Dec 2026 07:00:00 GMT" },
    });
    expect(ids).toEqual({ feedId: "f", versionId: "v" });
    expect(calls[0]?.args).toMatchObject({
      p_description: "About notes.",
      p_license: "CC-BY-SA-4.0",
      p_credits: [{ title: "OWASP Top 10:2021", license: "CC-BY-SA-4.0" }],
      p_etag: '"e"',
      p_last_modified: "Sat, 12 Dec 2026 07:00:00 GMT",
    });
  });

  it("HOST-2, HOST-7: stores a file for its owner, and sends neither owner nor feed for an address", async () => {
    const version = {
      url: null,
      contentHash: "sha256:x",
      reader: 4,
      format: 1,
      title: "Hokusai",
      author: "Claude",
      homepage: null,
      language: "en",
      description: null,
      license: null,
      credits: null,
      skippedCount: 0,
      items: [],
      validators: { etag: null, lastModified: null },
    };
    const { client, calls } = fakeClient(() => [{ feed_id: "f", version_id: "v" }]);
    const store = dataApiStore(client, NO_FILES);
    await store.storeVersion({ ...version, owner: "u1" });
    await store.storeVersion({ ...version, owner: "u1", feedId: "f" });
    await store.storeVersion({ ...version, url: "https://example.com/learn.json" });
    expect(
      calls.map((call) => [call.args?.p_url, call.args?.p_owner, call.args?.p_feed_id]),
    ).toEqual([
      [null, "u1", undefined],
      [null, "u1", "f"],
      ["https://example.com/learn.json", undefined, undefined],
    ]);
    expect(calls[2]?.args).not.toHaveProperty("p_owner");
  });

  it("UPD-24: records a check, and reads a refused one as false", async () => {
    const recorded = fakeClient(() => true);
    expect(await dataApiStore(recorded.client, NO_FILES).recordCheck("u1", 60)).toBe(true);
    expect(recorded.calls[0]).toMatchObject({
      name: "record_source_check",
      args: { p_owner: "u1", p_seconds: 60 },
    });
    // A function that returns no row answers null.
    expect(await dataApiStore(fakeClient(() => null).client, NO_FILES).recordCheck("u1", 60)).toBe(
      false,
    );
  });

  it("UPD-24: lets checks run on a backend that doesn't have the limit yet, and fails on other errors", async () => {
    const failing = (code: string): DataApiClient => ({
      rpc: async () => ({ data: null, error: { code, message: "refused" } }),
      selectWhere: async () => ({ data: [], error: null }),
      updateWhere: async () => ({ data: [], error: null }),
    });
    expect(await dataApiStore(failing("PGRST202"), NO_FILES).recordCheck("u1", 60)).toBe(true);
    await expect(dataApiStore(failing("42501"), NO_FILES).recordCheck("u1", 60)).rejects.toThrow(
      "record_source_check",
    );
  });

  it("UPD-2: reads the due feeds with their validators", async () => {
    const { client, calls } = fakeClient(() => [
      { feed_id: "f", url: "https://example.com/learn.json", etag: null, last_modified: "then" },
    ]);
    const due = await dataApiStore(client, NO_FILES).feedsToCheck("u1", 3, 4);
    expect(calls[0]).toMatchObject({
      name: "feeds_to_check",
      args: { p_owner: "u1", p_reader: 3, p_limit: 4 },
    });
    expect(due).toEqual([
      {
        feedId: "f",
        url: "https://example.com/learn.json",
        validators: { etag: null, lastModified: "then" },
      },
    ]);
  });

  it("UPD-7: lists only subscriptions whose feed has another newest version", async () => {
    const { client } = fakeClient(() => [
      {
        id: "s1",
        auto_update: false,
        accepted_version_id: "v1",
        feeds: { newest_version_id: "v2" },
      },
      {
        id: "s2",
        auto_update: true,
        accepted_version_id: "v3",
        feeds: [{ newest_version_id: "v3" }],
      },
      {
        id: "s3",
        auto_update: true,
        accepted_version_id: "v4",
        feeds: { newest_version_id: null },
      },
      // HOST-17: an agent's new source waits; it has no update.
      {
        id: "s4",
        auto_update: false,
        accepted_version_id: null,
        feeds: { newest_version_id: "v5" },
      },
    ]);
    expect(await dataApiStore(client, NO_FILES).pendingSubscriptions("u1")).toEqual([
      { subscriptionId: "s1", autoUpdate: false, acceptedVersionId: "v1", newestVersionId: "v2" },
    ]);
  });

  it("reads a version's items in feed order, a page at a time", async () => {
    const total = PAGE_SIZE + 2;
    const { client, calls } = fakeClient((call) => {
      const [from, to] = call.options?.range ?? [0, 0];
      return Array.from({ length: Math.max(0, Math.min(to, total - 1) - from + 1) }, (_, i) => ({
        item_id: `i${from + i}`,
        policy: "memorize",
        revision: `r${from + i}`,
        item_revisions: { kind: "concept", content: { term: "T", body: "B" } },
      }));
    });
    const items = await dataApiStore(client, NO_FILES).versionItems("v1");
    expect(items).toHaveLength(total);
    expect(items[PAGE_SIZE + 1]).toEqual({
      id: `i${PAGE_SIZE + 1}`,
      kind: "concept",
      policy: "memorize",
      revision: `r${PAGE_SIZE + 1}`,
      content: { term: "T", body: "B" },
    });
    expect(calls.map((call) => call.options)).toEqual([
      { order: "position", range: [0, PAGE_SIZE - 1] },
      { order: "position", range: [PAGE_SIZE, 2 * PAGE_SIZE - 1] },
    ]);
  });

  it("MCP-13: reads a version's source fields and items with their URLs, as an export does", async () => {
    const { client, calls } = fakeClient((call) =>
      call.name === "feed_versions"
        ? [
            {
              format: 1,
              title: "Hokusai",
              author: null,
              homepage: null,
              language: "en",
              description: "Prints.",
              license: null,
              credits: null,
            },
          ]
        : [
            {
              item_id: "edo",
              policy: "memorize",
              url: "https://en.wikipedia.org/wiki/Edo",
              revision: "r1",
              item_revisions: [{ kind: "concept", content: { term: "Edo", body: "B" } }],
            },
          ],
    );
    expect(await dataApiStore(client, NO_FILES).storedVersion("v1")).toEqual({
      format: 1,
      source: {
        title: "Hokusai",
        author: null,
        homepage: null,
        language: "en",
        description: "Prints.",
        license: null,
        credits: null,
      },
      items: [
        {
          id: "edo",
          kind: "concept",
          policy: "memorize",
          url: "https://en.wikipedia.org/wiki/Edo",
          revision: "r1",
          content: { term: "Edo", body: "B" },
        },
      ],
    });
    expect(calls.map((call) => [call.name, call.equal])).toEqual([
      ["feed_versions", { id: "v1" }],
      ["feed_version_items", { version_id: "v1" }],
    ]);
  });

  it("HOST-17, MCP-17: stores an agent's new source, and a newer version only on the newest", async () => {
    const version = {
      url: null,
      contentHash: "sha256:x",
      reader: 4,
      format: 1,
      title: "Hokusai",
      author: "Claude",
      homepage: null,
      language: "en",
      description: null,
      license: null,
      credits: null,
      skippedCount: 0,
      items: [],
      validators: { etag: null, lastModified: null },
    };
    const stored = fakeClient(() => [{ feed_id: "f", version_id: "v2" }]);
    const store = dataApiStore(stored.client, NO_FILES);
    await store.storeVersion({ ...version, owner: "u1", origin: "agent" });
    expect(await store.storeNewerVersion({ ...version, owner: "u1", feedId: "f" }, "v1")).toEqual({
      feedId: "f",
      versionId: "v2",
    });
    expect(stored.calls.map((call) => [call.args?.p_origin, call.args?.p_base_version])).toEqual([
      ["agent", undefined],
      [undefined, "v1"],
    ]);
    // store_feed_version returns no row when another write came first.
    const beaten = dataApiStore(fakeClient(() => []).client, NO_FILES);
    expect(
      await beaten.storeNewerVersion({ ...version, owner: "u1", feedId: "f" }, "v1"),
    ).toBeNull();
    await expect(beaten.storeVersion({ ...version, owner: "u1" })).rejects.toThrow("no IDs");
  });

  it("HOST-4, MCP-13: reads the user's hosted sources, waiting ones included", async () => {
    const { client, calls } = fakeClient(() => [
      {
        subscription_id: "s1",
        feed_id: "f1",
        origin: "agent",
        accepted_version_id: null,
        content_hash: null,
        newest_version_id: "v1",
        newest_content_hash: "sha256:1",
        title: "Hokusai",
        author: "Claude",
        skipped_count: 0,
        policy_counts: { memorize: 26, lesson: 12 },
      },
    ]);
    expect(await dataApiStore(client, NO_FILES).hostedSources("u1")).toEqual([
      {
        subscriptionId: "s1",
        feedId: "f1",
        origin: "agent",
        acceptedVersionId: null,
        contentHash: null,
        newestVersionId: "v1",
        newestContentHash: "sha256:1",
        title: "Hokusai",
        author: "Claude",
        skippedCount: 0,
        policyCounts: { memorize: 26, lesson: 12 },
      },
    ]);
    expect(calls[0]).toMatchObject({ name: "hosted_sources", args: { p_owner: "u1" } });
  });

  it("MCP-10, MCP-18, HOST-17: finds a token's owner, counts writes and discards waiting sources", async () => {
    const { client, calls } = fakeClient((call) =>
      call.name === "access_token_owner" ? (call.args?.p_hash === "h" ? "u1" : null) : true,
    );
    const store = dataApiStore(client, NO_FILES);
    expect(await store.accessTokenOwner("h")).toBe("u1");
    expect(await store.accessTokenOwner("other")).toBeNull();
    expect(await store.recordAgentWrite("u1", 300)).toBe(true);
    expect(await store.discardWaitingSource("u1", "f1")).toBe(true);
    expect(calls.slice(2).map((call) => [call.name, call.args])).toEqual([
      ["record_agent_write", { p_owner: "u1", p_limit: 300 }],
      ["discard_waiting_source", { p_owner: "u1", p_feed: "f1" }],
    ]);
    const refused = dataApiStore(fakeClient(() => false).client, NO_FILES);
    expect(await refused.recordAgentWrite("u1", 300)).toBe(false);
    expect(await refused.discardWaitingSource("u1", "f1")).toBe(false);
  });
  it("UPD-12, UPD-13: accepts only from the copy it compared, with or without counts", async () => {
    const { client, calls } = fakeClient((call) =>
      call.equal?.accepted_version_id === "v1" ? [{ id: "s1" }] : [],
    );
    const store = dataApiStore(client, NO_FILES);
    expect(await store.acceptVersion("s1", "v1", "v2", null)).toBe(true);
    expect(calls[0]).toMatchObject({
      kind: "update",
      name: "subscriptions",
      values: { accepted_version_id: "v2" },
      equal: { id: "s1", accepted_version_id: "v1" },
    });
    expect(calls[0]?.values).not.toHaveProperty("updated_at");

    expect(await store.acceptVersion("s1", "v0", "v2", { added: 1, changed: 2, removed: 3 })).toBe(
      false,
    );
    expect(calls[1]?.values).toMatchObject({
      accepted_version_id: "v2",
      updated_at: expect.any(String),
      updated_new: 1,
      updated_changed: 2,
      updated_removed: 3,
    });
  });

  describe("DATA-11: a version too large for one request", () => {
    const version = (bodies: string[]) => ({
      url: null,
      owner: "u1",
      feedId: "f",
      contentHash: "sha256:x",
      reader: 5,
      format: 1,
      title: "Words",
      author: null,
      homepage: null,
      language: "en",
      description: null,
      license: null,
      credits: null,
      skippedCount: 0,
      items: bodies.map((body, position) => ({
        item_id: `i${position}`,
        position,
        revision: `sha256:${position}`,
        kind: "concept",
        content: { term: "t", body },
        policy: "memorize",
        url: null,
      })),
      validators: { etag: null, lastModified: null },
    });
    const bytes = (call: Call) => Buffer.byteLength(JSON.stringify(call.args));
    const stored = () =>
      fakeClient((call) =>
        call.name === "store_feed_part" ? null : [{ feed_id: "f", version_id: "v" }],
      );

    // One item each, larger than a request: ASCII, and the text that grows the
    // most as UTF-8, when it is escaped once more, and with surrogate pairs.
    it.each([
      ["letters", "x"],
      ["three-byte characters", "\u65e5"],
      ["quotation marks", '"'],
      ["backslashes", "\\"],
      ["surrogate pairs", "\u{1f3b2}"],
      ["surrogate pairs at odd places", "a\u{1f3b2}\u{1f3b2}"],
    ])("goes in parts that each fit, and add up to its items: %s", async (_, text) => {
      const large = version([text.repeat(1_200_000 / text.length), "last"]);
      const { client, calls } = stored();
      expect(await dataApiStore(client, NO_FILES).storeNewerVersion(large, "v1")).toEqual({
        feedId: "f",
        versionId: "v",
      });
      const parts = calls.slice(0, -1);
      expect(parts.length).toBeGreaterThan(1);
      for (const call of calls) expect(bytes(call)).toBeLessThanOrEqual(MAX_REQUEST_BYTES);
      expect(parts.map((call) => [call.name, call.args?.p_part])).toEqual(
        parts.map((_, index) => ["store_feed_part", index]),
      );
      const content = parts.map((call) => call.args?.p_content as string);
      // A half of a pair isn't valid text for the database.
      for (const part of content) expect(Buffer.from(part).toString() === part).toBe(true);
      expect(JSON.parse(content.join(""))).toEqual(large.items);

      const last = calls.at(-1);
      expect(last?.name).toBe("store_feed_version_from_parts");
      expect(last?.args).toMatchObject({
        p_upload: parts[0]?.args?.p_upload,
        p_parts: parts.length,
        p_version: { p_owner: "u1", p_feed_id: "f", p_base_version: "v1", p_title: "Words" },
      });
      expect(last?.args?.p_version).not.toHaveProperty("p_items");
      expect(new Set(parts.map((call) => call.args?.p_upload)).size).toBe(1);
    });

    it("goes in one request as long as it fits", async () => {
      const { client, calls } = stored();
      const store = dataApiStore(client, NO_FILES);
      await store.storeVersion(version([""]));
      const room = MAX_REQUEST_BYTES - bytes(calls[0] as Call);
      await store.storeVersion(version(["x".repeat(room)]));
      expect(calls.map((call) => call.name)).toEqual(["store_feed_version", "store_feed_version"]);
      expect(bytes(calls[1] as Call)).toBe(MAX_REQUEST_BYTES);
      await store.storeVersion(version(["x".repeat(room + 1)]));
      expect(calls[2]?.name).toBe("store_feed_part");
    });
  });

  it("throws what the Data API refuses, naming the call", async () => {
    const client: DataApiClient = {
      rpc: () => Promise.resolve({ data: null, error: { message: "denied", code: "42501" } }),
      selectWhere: () => Promise.resolve({ data: null, error: null }),
      updateWhere: () => Promise.resolve({ data: null, error: null }),
    };
    await expect(dataApiStore(client, NO_FILES).recordFetch("f", null)).rejects.toThrow(
      "record_feed_fetch: 42501 denied",
    );
  });
});

describe("files in the Data API store", () => {
  const FILE = { sha256: "a".repeat(64), type: "audio/mpeg", bytes: new Uint8Array([1, 2, 3]) };

  /** Records the calls and what happens to the files in one list. */
  function withFiles(answers: Record<string, unknown>) {
    const steps: string[] = [];
    const { client, calls } = fakeClient(({ name }) => {
      steps.push(name);
      return answers[name] ?? null;
    });
    const store = dataApiStore(client, {
      put: async ({ sha256 }) => void steps.push(`put ${sha256.slice(0, 3)}`),
      get: async (sha256) => new Uint8Array(Buffer.from(sha256)),
      delete: async (hashes) => void steps.push(`delete ${hashes.join()}`),
    });
    return { store, steps, calls };
  }

  it("UP-7: records a file before it is put into the bucket, and that it is there after", async () => {
    const { store, steps, calls } = withFiles({ begin_media_upload: "send" });
    expect(await store.storeMedia("u1", FILE, 200)).toBe("stored");
    expect(steps).toEqual(["begin_media_upload", "put aaa", "finish_media_upload"]);
    expect(calls[0]?.args).toEqual({
      p_owner: "u1",
      p_sha256: FILE.sha256,
      p_type: "audio/mpeg",
      p_bytes: 3,
      p_limit: 200,
    });
  });

  it("UP-6: puts a file someone else sent only once, and none that is refused", async () => {
    for (const [answer, result] of [
      ["stored", "stored"],
      ["full", "full"],
      ["busy", "busy"],
    ]) {
      const { store, steps } = withFiles({ begin_media_upload: answer });
      expect(await store.storeMedia("u1", FILE, 200)).toBe(result);
      expect(steps).toEqual(["begin_media_upload"]);
    }
  });

  it("MEDIA-8: deletes unused files from the bucket before it forgets them", async () => {
    const { store, steps } = withFiles({ claim_unused_media: ["a", "b"] });
    await store.deleteUnusedFeedData();
    expect(steps).toEqual([
      "delete_unused_feed_data",
      "claim_unused_media",
      "delete a,b",
      "forget_media",
    ]);
  });

  it("DATA-11, UP-6: asks for more files than one request takes in several", async () => {
    const hashes = Array.from({ length: HASHES_PER_REQUEST + 1 }, (_, n) =>
      n.toString(16).padStart(64, "0"),
    );
    const asked: string[][] = [];
    const { client } = fakeClient(() => null);
    const store = dataApiStore(
      {
        ...client,
        rpc: async (_fn, args) => {
          const { p_hashes } = args as { p_hashes: string[] };
          asked.push(p_hashes);
          expect(Buffer.byteLength(JSON.stringify(args))).toBeLessThan(MAX_REQUEST_BYTES);
          return { data: Object.fromEntries(p_hashes.map((hash) => [hash, 7])), error: null };
        },
      },
      NO_FILES,
    );
    expect([...(await store.userMedia("u1", hashes)).keys()]).toEqual(hashes);
    expect(asked.map(({ length }) => length)).toEqual([HASHES_PER_REQUEST, 1]);
  });

  it("cleans up a backend that doesn't keep files yet", async () => {
    const { client } = fakeClient(() => null);
    const missing: DataApiClient = {
      ...client,
      rpc: async (fn) =>
        fn === "claim_unused_media"
          ? { data: null, error: { code: "PGRST202", message: "no such function" } }
          : { data: null, error: null },
    };
    await expect(dataApiStore(missing, NO_FILES).deleteUnusedFeedData()).resolves.toBeUndefined();
  });

  it("UP-8, UP-13: stores an upload from its parts, for review when asked to", async () => {
    const answer = { feed_id: "f", result: "updated", added: 1, changed: 2, removed: 3 };
    const { store, steps, calls } = withFiles({ store_upload: answer });
    const version = {
      url: null,
      owner: "u1",
      feedId: "f",
      contentHash: "sha256:x",
      reader: 5,
      format: 1,
      title: "Words",
      author: null,
      homepage: null,
      language: "en",
      description: null,
      license: null,
      credits: null,
      skippedCount: 0,
      items: [],
      validators: { etag: null, lastModified: null },
    };
    const stored = await store.storeUpload(version, false);
    expect(stored).toEqual({
      feedId: "f",
      result: "updated",
      changes: { added: 1, changed: 2, removed: 3 },
    });
    expect(steps).toEqual(["store_feed_part", "store_upload"]);
    expect(calls[1]?.args).toMatchObject({
      p_parts: 1,
      p_version: { p_owner: "u1", p_feed_id: "f", p_title: "Words" },
    });
    // A backend that doesn't know p_review yet takes every other upload.
    expect(calls[1]?.args).not.toHaveProperty("p_review");
    await store.storeUpload(version, true);
    expect(calls[3]?.args).toMatchObject({ p_review: true, p_version: { p_owner: "u1" } });
  });
});
