// What coding agents do with the user's hosted sources through the MCP
// server's tools: list and read them, create one, change one and discard a
// new one. The MCP wiring lives in mcp.ts; this file holds the rules.
// docs/architecture/mcp-server.md, "The tools" and "Writing" (MCP-13 to MCP-18)
import { exportFeed, type Feed, type StoredVersion } from "@notablia/feed";
import { MAX_BYTES } from "./fetch-feed.ts";
import { acceptIfSilent, MAX_HOSTED_SOURCES } from "./file.ts";
import { checkMedia } from "./media.ts";
import { type ContentError, type DescribedVersion, describeVersion } from "./read-feed.ts";
import type { HostedSource, Store } from "./store.ts";

/** MCP-18 */
export const AGENT_WRITES_PER_HOUR = 300;

/** How often a write applies its change again when another write came first (MCP-17). */
export const WRITE_ATTEMPTS = 3;

/** The function URL answers at most 6 MB; an answer keeps room for its envelope. */
export const MAX_ANSWER_BYTES = 6 * 1024 * 1024 - 64 * 1024;

export const MESSAGES = {
  notFound: "No source of the user has this ID. list_sources lists them.",
  tooMany: "Too many changes in a short time. Wait a few minutes.",
  limit:
    "The user has 50 sources from files, agents and repositories, the most notablia keeps for now. They can remove one in the app.",
  already: (id: string) => `The user already has this source. Its ID is ${id}.`,
  invalid: (detail: string) => `This feed has errors, so notablia can't store it. ${detail}`,
  newerFormat: "This feed uses a newer format than notablia understands yet.",
  tooBig:
    "This feed is too big. notablia takes feeds up to 5 MB and 10,000 items, with sounds and pictures up to 300 MB.",
  order: "order must name every item once.",
  noItem: (id: string) => `remove names an item the source doesn't have: ${id}.`,
  repository: "A repository uploads this source. Change it there.",
  nothingChanged: "Nothing changed.",
  changedMeanwhile: "The source changed while you wrote. Read it again with get_source.",
  added: "The user added this source, so only they can remove it, in the app.",
  tooBigToRead: "This source is too big to read here. The user can export it in the app.",
  waits: (title: string) => `${title} waits for the user on Sources and Today.`,
  created: (title: string) =>
    `${title} waits for the user on Sources and Today, where they add it.`,
  review: "The changes wait for the user's review.",
  silent: "The change adds, changes and removes no item, so the user has it already.",
  discarded: (title: string) => `${title} was discarded.`,
} as const;

/** A tool's answer: a JSON object for the agent, or an error in words. */
export type AgentResult =
  { ok: true; data: Record<string, unknown> } | { ok: false; error: string };

export interface AgentContext {
  userId: string;
  store: Store;
  log?: (message: string, error: unknown) => void;
}

/** A change of `update_source` (MCP-14): applied in this order. */
export interface SourceChange {
  info?: Record<string, unknown> | undefined;
  put?: Record<string, unknown>[] | undefined;
  remove?: string[] | undefined;
  order?: string[] | undefined;
}

const fail = (error: string): AgentResult => ({ ok: false, error });

/** What list_sources and get_source say about a source. */
function facts(source: HostedSource) {
  const items = Object.values(source.policyCounts).reduce((sum, count) => sum + count, 0);
  return {
    id: source.feedId,
    title: source.title,
    author: source.author,
    origin: source.origin,
    added: source.acceptedVersionId !== null,
    items,
    itemsByPolicy: source.policyCounts,
    skippedItems: source.skippedCount,
    changesWaitForReview:
      source.acceptedVersionId !== null && source.acceptedVersionId !== source.newestVersionId,
  };
}

function counts({ version, policyCounts }: DescribedVersion) {
  return {
    items: version.items.length,
    itemsByPolicy: policyCounts,
    skippedItems: version.skippedCount,
  };
}

/** Why a feed can't be stored, in words. */
export function describeContentError(error: ContentError): string {
  switch (error.error) {
    case "invalid":
      return MESSAGES.invalid(error.detail);
    case "not-a-feed":
      return MESSAGES.invalid("format is missing.");
    case "newer-format":
      return MESSAGES.newerFormat;
    case "too-big":
      return MESSAGES.tooBig;
  }
}

/**
 * Checks a feed like a file (MCP-14): its revisions filled in, then FEED-1 to
 * FEED-17, and that the user has each file it names (MEDIA-13).
 */
async function describe(
  { userId, store }: AgentContext,
  feed: unknown,
): Promise<DescribedVersion | string> {
  const text = JSON.stringify(feed);
  if (Buffer.byteLength(text) > MAX_BYTES) return MESSAGES.tooBig;
  const described = await describeVersion(text, null, { etag: null, lastModified: null });
  if (!described.ok) return describeContentError(described);
  const lacking = await checkMedia(userId, described, store);
  return lacking ? describeContentError(lacking) : described;
}

/** A stored version as a feed without revisions, as get_source returns it. */
function feedOf(version: StoredVersion): Feed {
  const feed = exportFeed(version);
  return {
    ...feed,
    items: feed.items.map(({ revision: _revision, ...item }) => item) as Feed["items"],
  };
}

/**
 * Applies `update_source`'s change to a feed (MCP-14); returns the result,
 * which the checks of MCP-14 read like a file, or an error.
 */
export function applyChange(feed: Feed, change: SourceChange): Record<string, unknown> | string {
  const source: Record<string, unknown> = { ...feed.source };
  for (const [field, value] of Object.entries(change.info ?? {})) {
    if (value === null) delete source[field];
    else source[field] = value;
  }
  const items: Record<string, unknown>[] = feed.items.map((item) => ({ ...item }));
  for (const item of change.put ?? []) {
    const at = items.findIndex((existing) => existing.id === item.id);
    if (at === -1) items.push(item);
    else items[at] = item;
  }
  for (const id of change.remove ?? []) {
    const at = items.findIndex((existing) => existing.id === id);
    if (at === -1) return MESSAGES.noItem(id);
    items.splice(at, 1);
  }
  let ordered = items;
  if (change.order) {
    const byId = new Map(items.map((item) => [item.id, item]));
    if (change.order.length !== items.length || new Set(change.order).size !== items.length) {
      return MESSAGES.order;
    }
    ordered = [];
    for (const id of change.order) {
      const item = byId.get(id);
      if (!item) return MESSAGES.order;
      ordered.push(item);
    }
  }
  return { ...feed, source, items: ordered };
}

/** Deletes what DATA-7 no longer keeps; a failure waits for the next write (DATA-7). */
async function cleanUp({ store, log = console.error }: AgentContext) {
  try {
    await store.deleteUnusedFeedData();
  } catch (error) {
    log("deleting unused feed data failed", error);
  }
}

async function find({ userId, store }: AgentContext, id: string) {
  return (await store.hostedSources(userId)).find((source) => source.feedId === id);
}

export async function listSources({ userId, store }: AgentContext): Promise<AgentResult> {
  const sources = await store.hostedSources(userId);
  return { ok: true, data: { sources: sources.map(facts) } };
}

export async function getSource(context: AgentContext, id: string): Promise<AgentResult> {
  const source = await find(context, id);
  if (!source) return fail(MESSAGES.notFound);
  const data = {
    ...facts(source),
    feed: feedOf(await context.store.storedVersion(source.newestVersionId)),
  };
  // The answer is the JSON text inside a JSON-RPC answer, which escapes it again.
  if (Buffer.byteLength(JSON.stringify(JSON.stringify(data))) > MAX_ANSWER_BYTES) {
    return fail(MESSAGES.tooBigToRead);
  }
  return { ok: true, data };
}

export async function createSource(context: AgentContext, feed: unknown): Promise<AgentResult> {
  const { userId, store } = context;
  if (!(await store.recordAgentWrite(userId, AGENT_WRITES_PER_HOUR))) return fail(MESSAGES.tooMany);
  const hosted = await store.hostedSources(userId);
  if (hosted.length >= MAX_HOSTED_SOURCES) return fail(MESSAGES.limit);
  const described = await describe(context, feed);
  if (typeof described === "string") return fail(described);

  // MCP-15, HOST-5: the same content as one of the user's sources, added or waiting.
  const hash = described.version.contentHash;
  const same = hosted.find(
    (source) => source.contentHash === hash || source.newestContentHash === hash,
  );
  if (same) return fail(MESSAGES.already(same.feedId));

  const stored = await store.storeVersion({ ...described.version, owner: userId, origin: "agent" });
  await cleanUp(context);
  return {
    ok: true,
    data: {
      id: stored.feedId,
      ...counts(described),
      message: MESSAGES.created(described.version.title),
    },
  };
}

export async function updateSource(
  context: AgentContext,
  id: string,
  change: SourceChange,
): Promise<AgentResult> {
  const { userId, store } = context;
  if (!(await store.recordAgentWrite(userId, AGENT_WRITES_PER_HOUR))) return fail(MESSAGES.tooMany);

  for (let attempt = 0; attempt < WRITE_ATTEMPTS; attempt++) {
    const source = await find(context, id);
    if (!source) return fail(MESSAGES.notFound);
    if (source.origin === "repository") return fail(MESSAGES.repository);
    const changed = applyChange(
      exportFeed(await store.storedVersion(source.newestVersionId)),
      change,
    );
    if (typeof changed === "string") return fail(changed);
    const described = await describe(context, changed);
    if (typeof described === "string") return fail(described);
    if (described.version.contentHash === source.newestContentHash) {
      return { ok: true, data: { ...counts(described), message: MESSAGES.nothingChanged } };
    }

    const stored = await store.storeNewerVersion(
      { ...described.version, owner: userId, feedId: source.feedId },
      source.newestVersionId,
    );
    // Another write stored a newer version meanwhile: apply the change to that one (MCP-17).
    if (!stored) continue;

    let message: string = MESSAGES.waits(described.version.title);
    if (source.acceptedVersionId !== null) {
      // MCP-16, HOST-8: a change of no item is the user's at once.
      const silent = await acceptIfSilent(
        source.subscriptionId,
        source.acceptedVersionId,
        stored.versionId,
        store,
      );
      message = silent ? MESSAGES.silent : MESSAGES.review;
    }
    await cleanUp(context);
    return { ok: true, data: { ...counts(described), message } };
  }
  return fail(MESSAGES.changedMeanwhile);
}

export async function discardSource(context: AgentContext, id: string): Promise<AgentResult> {
  const { userId, store } = context;
  if (!(await store.recordAgentWrite(userId, AGENT_WRITES_PER_HOUR))) return fail(MESSAGES.tooMany);
  const source = await find(context, id);
  if (!source) return fail(MESSAGES.notFound);
  if (source.acceptedVersionId !== null) return fail(MESSAGES.added);
  // The user may have added it a moment ago.
  if (!(await store.discardWaitingSource(userId, source.feedId))) return fail(MESSAGES.added);
  return { ok: true, data: { message: MESSAGES.discarded(source.title) } };
}
