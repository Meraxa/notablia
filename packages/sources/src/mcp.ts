// The MCP server for coding agents: stateless Streamable HTTP on /mcp, an
// access token per request, and the tools of agent.ts.
// docs/architecture/mcp-server.md, "The server" (MCP-9 to MCP-13)
import { createHash } from "node:crypto";
import {
  type CallToolResult,
  createMcpHandler,
  isLegacyRequest,
  McpServer,
  WebStandardStreamableHTTPServerTransport,
} from "@modelcontextprotocol/server";
import * as z from "zod";
import {
  type AgentContext,
  type AgentResult,
  createSource,
  discardSource,
  getSource,
  listSources,
  updateSource,
} from "./agent.ts";
import type { Store } from "./store.ts";
import { writingGuide } from "./writing-guide.ts";

/** MCP-11: what an agent reads when it connects. */
export const INSTRUCTIONS =
  "notablia is a learning app. This server reads and writes the user's notablia sources: courses and collections of items to learn. Call get_writing_guide before you write anything. Nothing you write reaches the user's learning directly: they review every new source and every change in the app first.";

/** MCP-10 */
export const TOKEN_MESSAGE =
  "Your notablia access token is missing, expired or revoked. Create a new one in Agents and repositories.";

/** SRC-19, for a tool that failed on notablia's side. */
const FAILED = "notablia can't be reached right now. Please try again.";

/** The function URL takes requests up to 6 MB; a feed takes up to 5 MB of it (FEED-3). */
const MAX_REQUEST_BYTES = 6 * 1024 * 1024;

const ACCESS_TOKEN = /^Bearer (notablia_[0-9a-f]{64})$/i;

/** The SHA-256 of the request's access token, or undefined without one of its form. */
export function accessTokenHash(authorization: string | null): string | undefined {
  const token = ACCESS_TOKEN.exec(authorization ?? "")?.[1];
  return token ? createHash("sha256").update(token).digest("hex") : undefined;
}

function rpcError(
  status: number,
  code: number,
  message: string,
  headers: Record<string, string> = {},
) {
  const response = Response.json(
    { jsonrpc: "2.0", id: null, error: { code, message } },
    { status, headers },
  );
  response.headers.set("cache-control", "no-store");
  return response;
}

const ID = z.string().describe("The source's ID, as list_sources gives it.");
const ITEM = z
  .record(z.string(), z.unknown())
  .describe("An item as in a learn.json file, without revision: id, kind, policy and its fields.");
const FEED = {
  format: z.number().describe("The feed format: 1."),
  source: z
    .record(z.string(), z.unknown())
    .describe("The source's fields: title, author, language, description, license, credits."),
  items: z.array(ITEM).describe("Every item, in the order the user learns them."),
};

/** The server of one request, acting for the token's owner (MCP-10, MCP-12). */
export function mcpServer(context: AgentContext, skill: string): McpServer {
  const server = new McpServer(
    { name: "notablia", version: "1.0.0" },
    { instructions: INSTRUCTIONS },
  );
  const log = context.log ?? console.error;
  const answer = async (tool: string, run: () => Promise<AgentResult>): Promise<CallToolResult> => {
    try {
      const result = await run();
      return result.ok
        ? { content: [{ type: "text", text: JSON.stringify(result.data) }] }
        : { isError: true, content: [{ type: "text", text: result.error }] };
    } catch (error) {
      log(`${tool} failed`, error);
      return { isError: true, content: [{ type: "text", text: FAILED }] };
    }
  };

  server.registerTool(
    "get_writing_guide",
    {
      title: "Get the writing guide",
      description:
        "How to write a notablia source: the notablia-feed skill, the item kinds and the JSON Schema of the feed format. Read it before you create or change a source.",
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    async () => ({ content: [{ type: "text", text: writingGuide(skill) }] }),
  );

  server.registerTool(
    "list_sources",
    {
      title: "List sources",
      description:
        "Lists the user's sources from files and agents: each one's ID, title, author, origin, whether the user added it or it waits for them, its item counts, and whether changes wait for the user's review.",
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    () => answer("list_sources", () => listSources(context)),
  );

  server.registerTool(
    "get_source",
    {
      title: "Get a source",
      description:
        "Returns a source's newest version as a feed, without revisions, with the facts list_sources gives. The newest version includes changes the user hasn't reviewed yet.",
      inputSchema: z.object({ id: ID }),
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    ({ id }) => answer("get_source", () => getSource(context, id)),
  );

  server.registerTool(
    "create_source",
    {
      title: "Create a source",
      description:
        "Stores a whole feed as a new source, which waits for the user to add it in the app. Returns its ID and item counts. Call get_writing_guide first.",
      inputSchema: z.object(FEED),
      annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false },
    },
    (feed) => answer("create_source", () => createSource(context, feed)),
  );

  server.registerTool(
    "update_source",
    {
      title: "Change a source",
      description:
        "Changes a source's newest version and stores the result, which waits for the user's review. info sets fields of source, null removes one; put replaces the item with the same ID where it stands, or adds it at the end; remove removes items by ID; order gives every item ID of the result once, in the new order. They apply in that order.",
      inputSchema: z.object({
        id: ID,
        info: z
          .record(z.string(), z.unknown())
          .optional()
          .describe("Fields of source to set; null removes an optional one."),
        put: z.array(ITEM).optional().describe("Whole items to replace or add."),
        remove: z.array(z.string()).optional().describe("IDs of items to remove."),
        order: z
          .array(z.string())
          .optional()
          .describe("Every item ID of the result once, in the new order."),
      }),
      annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false },
    },
    ({ id, ...change }) => answer("update_source", () => updateSource(context, id, change)),
  );

  server.registerTool(
    "discard_source",
    {
      title: "Discard a new source",
      description:
        "Deletes a new source that waits for the user, with all its versions, such as a duplicate you created. A source the user added can only be removed by the user, in the app.",
      inputSchema: z.object({ id: ID }),
      annotations: { readOnlyHint: false, destructiveHint: true, openWorldHint: false },
    },
    ({ id }) => answer("discard_source", () => discardSource(context, id)),
  );

  return server;
}

export interface McpDeps {
  /** The store of the backend the request's path names (MCP-9). */
  store: Store;
  /** The text of .agents/skills/notablia-feed/SKILL.md (HOST-16). */
  skill: string;
  log?: (message: string, error: unknown) => void;
}

/**
 * Answers one request to the MCP server (MCP-9, MCP-10): stateless, with
 * JSON answers, for the 2026-07-28 revision and for 2025-era clients alike.
 */
export async function serveMcp(
  request: Request,
  { store, skill, log }: McpDeps,
): Promise<Response> {
  if (request.method !== "POST") {
    return rpcError(405, -32000, "Method not allowed.", { allow: "POST" });
  }
  const tokenHash = accessTokenHash(request.headers.get("authorization"));
  const userId = tokenHash ? await store.accessTokenOwner(tokenHash) : null;
  if (!userId) return rpcError(401, -32001, TOKEN_MESSAGE, { "www-authenticate": "Bearer" });

  const context: AgentContext = { userId, store, ...(log ? { log } : {}) };
  const factory = () => mcpServer(context, skill);
  const onerror = (error: Error) => (log ?? console.error)("mcp request failed", error);

  if (await isLegacyRequest(request, undefined, { maxRequestBodySize: MAX_REQUEST_BYTES })) {
    // 2025-era clients: one server per request, without a session, answered in JSON.
    const server = factory();
    const transport = new WebStandardStreamableHTTPServerTransport({
      sessionIdGenerator: undefined,
      enableJsonResponse: true,
    });
    transport.onerror = onerror;
    await server.connect(transport);
    try {
      return await transport.handleRequest(request);
    } finally {
      await server.close();
    }
  }
  return createMcpHandler(factory, {
    legacy: "reject",
    responseMode: "json",
    maxRequestBodySize: MAX_REQUEST_BYTES,
    onerror,
  }).fetch(request);
}
