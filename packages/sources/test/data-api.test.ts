import { describe, expect, it } from "vitest";
import { type DataApiClient, dataApiStore, PAGE_SIZE, type SelectOptions } from "../src/index.ts";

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
    const ids = await dataApiStore(client).storeVersion({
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
    const store = dataApiStore(client);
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
    expect(await dataApiStore(recorded.client).recordCheck("u1", 60)).toBe(true);
    expect(recorded.calls[0]).toMatchObject({
      name: "record_source_check",
      args: { p_owner: "u1", p_seconds: 60 },
    });
    // A function that returns no row answers null.
    expect(await dataApiStore(fakeClient(() => null).client).recordCheck("u1", 60)).toBe(false);
  });

  it("UPD-24: lets checks run on a backend that doesn't have the limit yet, and fails on other errors", async () => {
    const failing = (code: string): DataApiClient => ({
      rpc: async () => ({ data: null, error: { code, message: "refused" } }),
      selectWhere: async () => ({ data: [], error: null }),
      updateWhere: async () => ({ data: [], error: null }),
    });
    expect(await dataApiStore(failing("PGRST202")).recordCheck("u1", 60)).toBe(true);
    await expect(dataApiStore(failing("42501")).recordCheck("u1", 60)).rejects.toThrow(
      "record_source_check",
    );
  });

  it("UPD-2: reads the due feeds with their validators", async () => {
    const { client, calls } = fakeClient(() => [
      { feed_id: "f", url: "https://example.com/learn.json", etag: null, last_modified: "then" },
    ]);
    const due = await dataApiStore(client).feedsToCheck("u1", 3, 4);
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
    ]);
    expect(await dataApiStore(client).pendingSubscriptions("u1")).toEqual([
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
    const items = await dataApiStore(client).versionItems("v1");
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

  it("UPD-12, UPD-13: accepts only from the copy it compared, with or without counts", async () => {
    const { client, calls } = fakeClient((call) =>
      call.equal?.accepted_version_id === "v1" ? [{ id: "s1" }] : [],
    );
    const store = dataApiStore(client);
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

  it("throws what the Data API refuses, naming the call", async () => {
    const client: DataApiClient = {
      rpc: () => Promise.resolve({ data: null, error: { message: "denied", code: "42501" } }),
      selectWhere: () => Promise.resolve({ data: null, error: null }),
      updateWhere: () => Promise.resolve({ data: null, error: null }),
    };
    await expect(dataApiStore(client).recordFetch("f", null)).rejects.toThrow(
      "record_feed_fetch: 42501 denied",
    );
  });
});
