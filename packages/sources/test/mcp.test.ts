import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client";
import type { StoredVersion, VersionItem } from "@notablia/feed";
import { SCHEMA_URL } from "@notablia/feed";
import { afterEach, describe, expect, it } from "vitest";
import {
  AGENT_WRITES_PER_HOUR,
  branchBackend,
  type HandlerDeps,
  type HostedSource,
  handleRequest,
  INSTRUCTIONS,
  MAX_HOSTED_SOURCES,
  MESSAGES,
  type Store,
  skillBody,
  TOKEN_MESSAGE,
  type VersionToStore,
  WRITE_ATTEMPTS,
} from "../src/index.ts";
import { NO_MEDIA } from "./stores.ts";

const USER = "u1";
const TOKEN = `notablia_${"ab".repeat(32)}`;
const SKILL = readFileSync(
  new URL("../../../.agents/skills/notablia-feed/SKILL.md", import.meta.url),
  "utf8",
);
const BACKEND = "https://prod--notablia.backend.example";

type Feed = { origin: "file" | "agent"; newest: string; accepted: string | null; owner: string };
type Version = StoredVersion & { contentHash: string; skipped: number };

/** A backend in memory: hosted feeds, their versions, and the user's subscriptions to them. */
function memoryStore() {
  const versions = new Map<string, Version>();
  const feeds = new Map<string, Feed>();
  const state = { writes: 0, next: 0, discarded: [] as string[] };

  function keep(version: VersionToStore): string {
    const id = `v${++state.next}`;
    versions.set(id, {
      format: version.format,
      contentHash: version.contentHash,
      skipped: version.skippedCount,
      source: {
        title: version.title,
        author: version.author,
        homepage: version.homepage,
        language: version.language,
        description: version.description,
        license: version.license,
        credits: version.credits,
      },
      items: version.items.map((item) => ({
        id: item.item_id,
        kind: item.kind,
        policy: item.policy,
        url: item.url,
        revision: item.revision,
        content: item.content,
      })),
    });
    return id;
  }

  function versionOf(id: string): Version {
    const version = versions.get(id);
    if (!version) throw new Error(`no version ${id}`);
    return version;
  }

  const store: Store = {
    ...NO_MEDIA,
    recordPreview: async () => true,
    async storeVersion(version) {
      const versionId = keep(version);
      if (version.feedId) {
        const feed = feeds.get(version.feedId);
        if (!feed) throw new Error("no feed");
        feed.newest = versionId;
        return { feedId: version.feedId, versionId };
      }
      const feedId = `f${state.next}`;
      feeds.set(feedId, {
        origin: version.origin ?? "file",
        newest: versionId,
        accepted: version.origin === "agent" ? null : versionId,
        owner: version.owner ?? "",
      });
      return { feedId, versionId };
    },
    async storeNewerVersion(version, base) {
      const feed = feeds.get(version.feedId ?? "");
      if (feed?.newest !== base) return null;
      return store.storeVersion(version);
    },
    isSubscribed: async () => false,
    async hostedSources(userId) {
      return [...feeds.entries()]
        .filter(([, feed]) => feed.owner === userId)
        .map(([feedId, feed]): HostedSource => {
          const newest = versionOf(feed.newest);
          const policyCounts: Record<string, number> = {};
          for (const item of newest.items) {
            policyCounts[item.policy] = (policyCounts[item.policy] ?? 0) + 1;
          }
          return {
            subscriptionId: `s-${feedId}`,
            feedId,
            origin: feed.origin,
            acceptedVersionId: feed.accepted,
            contentHash: feed.accepted ? versionOf(feed.accepted).contentHash : null,
            newestVersionId: feed.newest,
            newestContentHash: newest.contentHash,
            title: newest.source.title,
            author: newest.source.author ?? null,
            policyCounts,
            skippedCount: newest.skipped,
          };
        });
    },
    deleteUnusedFeedData: async () => {},
    recordCheck: async () => true,
    feedsToCheck: async () => [],
    recordFetch: async () => {},
    pendingSubscriptions: async () => [],
    versionItems: async (id): Promise<VersionItem[]> =>
      versionOf(id).items.map(({ url: _url, ...item }) => item),
    async acceptVersion(subscriptionId, from, to) {
      const feed = feeds.get(subscriptionId.replace(/^s-/, ""));
      if (feed?.accepted !== from) return false;
      feed.accepted = to;
      return true;
    },
    accessTokenOwner: async (hash) =>
      hash === createHash("sha256").update(TOKEN).digest("hex") ? USER : null,
    async recordAgentWrite(_userId, limit) {
      if (state.writes >= limit) return false;
      state.writes++;
      return true;
    },
    storedVersion: async (id) => versionOf(id),
    async discardWaitingSource(userId, feedId) {
      const feed = feeds.get(feedId);
      if (feed?.owner !== userId || feed.accepted !== null) return false;
      feeds.delete(feedId);
      state.discarded.push(feedId);
      return true;
    },
  };
  return { store, feeds, versions, state };
}

function deps(store: Store, backendFor: HandlerDeps["mcp"]["backendFor"] = () => BACKEND) {
  const asked: string[] = [];
  const handler: HandlerDeps = {
    verifier: { verify: async () => undefined },
    storeFor: (backend) => {
      asked.push(backend);
      return store;
    },
    fetchFeed: async () => {
      throw new Error("agents never fetch");
    },
    mcp: { backendFor, skill: SKILL },
    log: () => {},
  };
  return { handler, asked };
}

const clients: Client[] = [];
afterEach(async () => {
  await Promise.all(clients.splice(0).map((client) => client.close()));
});

/** The MCP SDK's client, talking to the handler in this process. */
async function connect(
  store: Store,
  { token = TOKEN, modern = false }: { token?: string; modern?: boolean } = {},
) {
  const { handler } = deps(store);
  const client = new Client(
    { name: "test-agent", version: "1.0.0" },
    modern ? { versionNegotiation: { mode: { pin: "2026-07-28" } } } : {},
  );
  const transport = new StreamableHTTPClientTransport(new URL("https://fn.example/mcp"), {
    fetch: (url, init) => handleRequest(new Request(url, init), handler),
    requestInit: { headers: { authorization: `Bearer ${token}` } },
  });
  await client.connect(transport);
  clients.push(client);
  return client;
}

/** Calls a tool; resolves to its JSON answer, or throws its error's words. */
async function call(client: Client, name: string, args: Record<string, unknown> = {}) {
  const result = await client.callTool({ name, arguments: args });
  const [first] = result.content as Array<{ type: string; text: string }>;
  if (result.isError) throw new Error(first?.text);
  return JSON.parse(first?.text ?? "null");
}

async function error(client: Client, name: string, args: Record<string, unknown> = {}) {
  const result = await client.callTool({ name, arguments: args });
  expect(result.isError).toBe(true);
  return (result.content as Array<{ text: string }>)[0]?.text;
}

/** A course an agent wrote: no revisions (HOST-3). */
function feed(terms = ["Edo", "Ukiyo-e"], source: Record<string, unknown> = {}) {
  return {
    format: 1,
    source: { title: "Hokusai", author: "Claude", language: "en", ...source },
    items: terms.map((term) => ({
      id: term.toLowerCase(),
      kind: "concept",
      policy: "memorize",
      term,
      body: `About ${term}.`,
    })),
  };
}

const concept = (id: string, term: string, body = `About ${term}.`) => ({
  id,
  kind: "concept",
  policy: "memorize",
  term,
  body,
});

const mcpPost = (body: unknown, headers: Record<string, string> = {}, method = "POST") =>
  new Request("https://fn.example/mcp", {
    method,
    headers: {
      "content-type": "application/json",
      accept: "application/json, text/event-stream",
      ...headers,
    },
    ...(method === "POST" ? { body: JSON.stringify(body) } : {}),
  });

const INITIALIZE = {
  jsonrpc: "2.0",
  id: 1,
  method: "initialize",
  params: {
    protocolVersion: "2025-06-18",
    capabilities: {},
    clientInfo: { name: "raw", version: "1.0.0" },
  },
};

describe("the MCP server's HTTP interface", () => {
  it("MCP-10: answers 401 without a token of the backend, before reading anything", async () => {
    const { store } = memoryStore();
    for (const authorization of [
      undefined,
      "Bearer nope",
      `Bearer notablia_${"cd".repeat(32)}`,
      `Basic ${TOKEN}`,
    ]) {
      const response = await handleRequest(
        mcpPost(INITIALIZE, authorization ? { authorization } : {}),
        deps(store).handler,
      );
      expect(response.status, authorization).toBe(401);
      expect(response.headers.get("www-authenticate")).toBe("Bearer");
      expect(await response.json()).toEqual({
        jsonrpc: "2.0",
        id: null,
        error: { code: -32001, message: TOKEN_MESSAGE },
      });
    }
    await expect(connect(store, { token: `notablia_${"cd".repeat(32)}` })).rejects.toThrow();
  });

  it("MCP-9: answers GET and DELETE with 405, and a request with JSON, without a session", async () => {
    const { store } = memoryStore();
    const auth = { authorization: `Bearer ${TOKEN}` };
    for (const method of ["GET", "DELETE"]) {
      const response = await handleRequest(mcpPost(null, auth, method), deps(store).handler);
      expect(response.status, method).toBe(405);
    }
    const response = await handleRequest(mcpPost(INITIALIZE, auth), deps(store).handler);
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toMatch(/^application\/json/);
    expect(response.headers.get("mcp-session-id")).toBeNull();
    const body = (await response.json()) as { result: { serverInfo: { name: string } } };
    expect(body.result.serverInfo.name).toBe("notablia");
  });

  it("MCP-9: /mcp writes to its backend, /mcp/<branch> to the branch's, and others answer 404", async () => {
    const { store } = memoryStore();
    const auth = { authorization: `Bearer ${TOKEN}` };
    const backendFor = (branch: string | null) =>
      branch === null ? BACKEND : branchBackend(["https://*--notablia.backend.example"], branch);
    for (const [path, backend] of [
      ["/mcp", BACKEND],
      ["/mcp/pr-117-kivs", "https://pr-117-kivs--notablia.backend.example"],
    ] as const) {
      const { handler, asked } = deps(store, backendFor);
      const request = new Request(`https://fn.example${path}`, mcpPost(INITIALIZE, auth));
      expect((await handleRequest(request, handler)).status, path).toBe(200);
      expect(asked).toEqual([backend]);
    }
    for (const path of ["/mcp/x--evil", "/mcp/a/b", "/mcp/"]) {
      const request = new Request(`https://fn.example${path}`, mcpPost(INITIALIZE, auth));
      expect((await handleRequest(request, deps(store, backendFor).handler)).status, path).toBe(
        404,
      );
    }
  });

  it("MCP-11, MCP-12: says what notablia is and offers exactly the six tools", async () => {
    for (const modern of [false, true]) {
      const client = await connect(memoryStore().store, { modern });
      expect(client.getInstructions()?.slice(0, 512)).toBe(INSTRUCTIONS);
      expect(INSTRUCTIONS.length).toBeLessThanOrEqual(512);
      const { tools } = await client.listTools();
      const hints = Object.fromEntries(
        tools.map((tool) => [
          tool.name,
          [tool.annotations?.readOnlyHint, tool.annotations?.destructiveHint],
        ]),
      );
      expect(hints, modern ? "modern" : "legacy").toEqual({
        get_writing_guide: [true, undefined],
        list_sources: [true, undefined],
        get_source: [true, undefined],
        create_source: [false, false],
        update_source: [false, false],
        discard_source: [false, true],
      });
    }
  });
});

describe("the tools", () => {
  it("get_writing_guide: the skill without its frontmatter, the kinds and the schema", async () => {
    const client = await connect(memoryStore().store);
    const result = await client.callTool({ name: "get_writing_guide", arguments: {} });
    const text = (result.content as Array<{ text: string }>)[0]?.text ?? "";
    expect(text.startsWith(skillBody(SKILL))).toBe(true);
    expect(text).not.toContain("name: notablia-feed");
    expect(text).toContain("### concept");
    expect(text).toContain("### lesson");
    expect(text).toContain(`"$id": "${SCHEMA_URL}"`);
  });

  it("HOST-17, MCP-15: create_source stores a new source from an agent, which waits", async () => {
    const { store, feeds } = memoryStore();
    const client = await connect(store);
    const created = await call(client, "create_source", feed());
    expect(created).toEqual({
      id: expect.any(String),
      items: 2,
      itemsByPolicy: { memorize: 2 },
      skippedItems: 0,
      message: "Hokusai waits for the user on Sources and Today, where they add it.",
    });
    expect(feeds.get(created.id)).toMatchObject({ origin: "agent", accepted: null });

    expect(await call(client, "list_sources")).toEqual({
      sources: [
        {
          id: created.id,
          title: "Hokusai",
          author: "Claude",
          origin: "agent",
          added: false,
          items: 2,
          itemsByPolicy: { memorize: 2 },
          skippedItems: 0,
          changesWaitForReview: false,
        },
      ],
    });

    // MCP-15: the same content again is refused, with the source's ID.
    expect(await error(client, "create_source", feed())).toBe(MESSAGES.already(created.id));
  });

  it("MCP-14: a feed with errors stores nothing and names the first error", async () => {
    const { store, feeds } = memoryStore();
    const client = await connect(store);
    const broken = feed();
    delete (broken.items[1] as { term?: string }).term;
    expect(await error(client, "create_source", broken)).toMatch(
      /^This feed has errors, so notablia can't store it\. items\[1\]\.term /,
    );
    expect(await error(client, "create_source", { ...feed(), format: 2 })).toBe(
      MESSAGES.newerFormat,
    );
    const huge = feed(Array.from({ length: 10_001 }, (_, index) => `Term ${index}`));
    expect(await error(client, "create_source", huge)).toBe(MESSAGES.tooBig);
    expect(feeds.size).toBe(0);
  });

  it("HOST-4: create_source refuses a 51st source from files and agents", async () => {
    const { store, feeds } = memoryStore();
    const client = await connect(store);
    for (let index = 0; index < MAX_HOSTED_SOURCES; index++) {
      await call(client, "create_source", feed([`Term-${index}`]));
    }
    expect(await error(client, "create_source", feed(["One-too-many"]))).toBe(MESSAGES.limit);
    expect(feeds.size).toBe(MAX_HOSTED_SOURCES);
  });

  it("MCP-13: get_source returns the newest version as a feed without revisions", async () => {
    const { store } = memoryStore();
    const client = await connect(store);
    const { id } = await call(client, "create_source", feed(["Edo"], { description: "Prints." }));
    expect(await call(client, "get_source", { id })).toMatchObject({
      id,
      added: false,
      feed: {
        format: 1,
        source: { title: "Hokusai", author: "Claude", language: "en", description: "Prints." },
        items: [concept("edo", "Edo")],
      },
    });
    for (const unknown of ["f999", "not an id"]) {
      expect(await error(client, "get_source", { id: unknown })).toBe(MESSAGES.notFound);
    }
  });

  it("MCP-14, MCP-16: update_source applies info, put, remove and order to the newest version", async () => {
    const { store, feeds } = memoryStore();
    const client = await connect(store);
    const { id } = await call(client, "create_source", feed(["Edo", "Ukiyo-e", "Fuji"]));
    // The user adds it, so the change waits for review.
    const source = feeds.get(id);
    if (!source) throw new Error("no source");
    source.accepted = source.newest;

    const updated = await call(client, "update_source", {
      id,
      info: { author: null, description: "The life of Hokusai." },
      put: [
        concept("ukiyo-e", "Ukiyo-e", "Pictures of the floating world."),
        concept("wave", "Wave"),
      ],
      remove: ["fuji"],
      order: ["wave", "edo", "ukiyo-e"],
    });
    expect(updated).toEqual({
      items: 3,
      itemsByPolicy: { memorize: 3 },
      skippedItems: 0,
      message: MESSAGES.review,
    });
    const { feed: result, changesWaitForReview } = await call(client, "get_source", { id });
    expect(result.source).toEqual({
      title: "Hokusai",
      language: "en",
      description: "The life of Hokusai.",
    });
    expect(result.items).toEqual([
      concept("wave", "Wave"),
      concept("edo", "Edo"),
      concept("ukiyo-e", "Ukiyo-e", "Pictures of the floating world."),
    ]);
    expect(changesWaitForReview).toBe(true);

    expect(
      await call(client, "update_source", { id, info: { description: "The life of Hokusai." } }),
    ).toMatchObject({
      message: MESSAGES.nothingChanged,
    });
  });

  it("MCP-14: update_source refuses a bad order, an unknown item and a result with errors", async () => {
    const { store, versions } = memoryStore();
    const client = await connect(store);
    const { id } = await call(client, "create_source", feed());
    const stored = versions.size;
    expect(await error(client, "update_source", { id, order: ["edo"] })).toBe(MESSAGES.order);
    expect(await error(client, "update_source", { id, order: ["edo", "edo"] })).toBe(
      MESSAGES.order,
    );
    expect(await error(client, "update_source", { id, remove: ["fuji"] })).toBe(
      MESSAGES.noItem("fuji"),
    );
    expect(await error(client, "update_source", { id, info: { title: null } })).toMatch(
      /^This feed has errors, so notablia can't store it\. source\.title /,
    );
    expect(await error(client, "update_source", { id: "f999", info: {} })).toBe(MESSAGES.notFound);
    expect(versions.size).toBe(stored);
  });

  it("MCP-16, HOST-8: a change of no item is accepted at once for an added source", async () => {
    const { store, feeds } = memoryStore();
    const client = await connect(store);
    const { id } = await call(client, "create_source", feed());
    const source = feeds.get(id);
    if (!source) throw new Error("no source");
    source.accepted = source.newest;
    const updated = await call(client, "update_source", { id, info: { description: "New." } });
    expect(updated.message).toBe(MESSAGES.silent);
    expect(source.accepted).toBe(source.newest);
    expect((await call(client, "get_source", { id })).changesWaitForReview).toBe(false);

    // A waiting source stays waiting.
    const waiting = await call(client, "create_source", feed(["Fuji"]));
    expect(
      (await call(client, "update_source", { id: waiting.id, info: { description: "New." } }))
        .message,
    ).toBe(MESSAGES.waits("Hokusai"));
    expect(feeds.get(waiting.id)?.accepted).toBeNull();
  });

  it("MCP-17: a write that finds a newer version applies its change to that one", async () => {
    const memory = memoryStore();
    const client = await connect(memory.store);
    const { id } = await call(client, "create_source", feed(["Edo"]));

    // Another agent's write lands between this write's read and its store.
    const { storeNewerVersion } = memory.store;
    let raced = 0;
    memory.store.storeNewerVersion = async (version, base) => {
      if (raced++ === 0) {
        const other = await memory.store.storedVersion(base);
        await memory.store.storeVersion({
          ...version,
          contentHash: "sha256:other",
          items: [
            ...other.items.map((item, position) => ({
              item_id: item.id,
              position,
              revision: item.revision,
              kind: item.kind,
              content: { ...item.content },
              policy: item.policy,
              url: item.url ?? null,
            })),
          ],
          title: "Hokusai by another agent",
        });
      }
      return storeNewerVersion(version, base);
    };
    await call(client, "update_source", { id, put: [concept("wave", "Wave")] });
    expect(raced).toBe(2);
    const { feed: result } = await call(client, "get_source", { id });
    // Built on the other write's version: its title, and this write's item.
    expect(result.source.title).toBe("Hokusai by another agent");
    expect(result.items.map((item: { id: string }) => item.id)).toEqual(["edo", "wave"]);

    // Always beaten, it gives up after WRITE_ATTEMPTS.
    let attempts = 0;
    memory.store.storeNewerVersion = async () => {
      attempts++;
      return null;
    };
    expect(await error(client, "update_source", { id, put: [concept("fuji", "Fuji")] })).toBe(
      MESSAGES.changedMeanwhile,
    );
    expect(attempts).toBe(WRITE_ATTEMPTS);
  });

  it("HOST-17: discard_source deletes a waiting source, never one the user added", async () => {
    const { store, feeds, state } = memoryStore();
    const client = await connect(store);
    const waiting = await call(client, "create_source", feed(["Edo"]));
    const added = await call(client, "create_source", feed(["Fuji"]));
    const source = feeds.get(added.id);
    if (!source) throw new Error("no source");
    source.accepted = source.newest;

    expect(await error(client, "discard_source", { id: added.id })).toBe(MESSAGES.added);
    expect(await call(client, "discard_source", { id: waiting.id })).toEqual({
      message: "Hokusai was discarded.",
    });
    expect(state.discarded).toEqual([waiting.id]);
    expect(await error(client, "discard_source", { id: waiting.id })).toBe(MESSAGES.notFound);
  });

  it("MCP-18: the 301st write in an hour does nothing, and reads aren't counted", async () => {
    const { store, feeds, state } = memoryStore();
    const client = await connect(store);
    const { id } = await call(client, "create_source", feed(["Edo"]));
    state.writes = AGENT_WRITES_PER_HOUR;
    expect(await error(client, "create_source", feed(["Fuji"]))).toBe(MESSAGES.tooMany);
    expect(await error(client, "update_source", { id, put: [concept("wave", "Wave")] })).toBe(
      MESSAGES.tooMany,
    );
    expect(await error(client, "discard_source", { id })).toBe(MESSAGES.tooMany);
    expect(feeds.size).toBe(1);
    expect((await call(client, "list_sources")).sources).toHaveLength(1);
    expect((await call(client, "get_source", { id })).feed.items).toHaveLength(1);
    expect(state.writes).toBe(AGENT_WRITES_PER_HOUR);
  });

  it("SRC-19: a tool that fails on notablia's side says so, without details", async () => {
    const { store } = memoryStore();
    const client = await connect({
      ...store,
      hostedSources: async () => {
        throw new Error("database down: secret detail");
      },
    });
    expect(await error(client, "list_sources")).toBe(
      "notablia can't be reached right now. Please try again.",
    );
  });
});
