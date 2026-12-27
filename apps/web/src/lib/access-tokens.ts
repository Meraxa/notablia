// A user's access tokens for the MCP server (MCP-1 to MCP-8): read, created
// and revoked through the Data API, each time and never kept on the device
// (MCP-8). docs/architecture/mcp-server.md, "Access tokens"
import { backend } from "./backend";

/** How long a new token lasts, in days (MCP-2). */
export type TokenDays = "30" | "90" | "365";

export const TOKEN_DAYS: readonly TokenDays[] = ["30", "90", "365"];

/** "How to connect an agent" in Agents and repositories and Your new token (MCP-1, MCP-3). */
export const CONNECT_AN_AGENT =
  "https://docs.notablia.dev/guide/authors/add-content-with-an-agent/";
/** How a repository uploads, for its setup (MCP-3). */
export const UPLOAD_A_REPOSITORY =
  "https://docs.notablia.dev/guide/authors/upload-from-a-repository/";

/** The most tokens that haven't expired a user can have (MCP-4). */
export const TOKEN_LIMIT = 10;

/** A token as the Access tokens card lists it: never its hash (DATA-10). */
export interface AccessToken {
  id: string;
  name: string;
  createdAt: Date;
  expiresAt: Date;
  /** When the MCP server last accepted it, or null if never (MCP-1). */
  lastUsedAt: Date | null;
}

/** Whether a user with these tokens can create another one (MCP-4, MCP-5). */
export function canCreateToken(tokens: readonly AccessToken[], now: Date): boolean {
  return tokens.filter((token) => token.expiresAt > now).length < TOKEN_LIMIT;
}

/** The user's tokens, newest first (MCP-1). */
export async function loadAccessTokens(): Promise<AccessToken[]> {
  const { data, error } = await backend()
    .from("access_tokens")
    .select("id, name, created_at, expires_at, last_used_at")
    .order("created_at", { ascending: false });
  if (error) throw new Error(error.message);
  return (data ?? []).map((row) => ({
    id: row.id as string,
    name: row.name as string,
    createdAt: new Date(row.created_at as string),
    expiresAt: new Date(row.expires_at as string),
    lastUsedAt: row.last_used_at ? new Date(row.last_used_at as string) : null,
  }));
}

export type CreateTokenResult =
  { ok: true; token: string } | { ok: false; error: "limit" | "failed" };

/** Creates a token, which only this answer carries (MCP-3); refuses an 11th (MCP-4). */
export async function createAccessToken(name: string, days: TokenDays): Promise<CreateTokenResult> {
  const { data, error } = await backend().rpc("create_access_token", {
    p_name: name,
    p_days: Number(days),
  });
  if (error) return { ok: false, error: error.code === "23514" ? "limit" : "failed" };
  return { ok: true, token: data as string };
}

/** Revokes a token: the MCP server refuses it from the next request on (MCP-7). */
export async function revokeAccessToken(id: string): Promise<void> {
  const { error } = await backend().from("access_tokens").delete().eq("id", id);
  if (error) throw new Error(error.message);
}

/** The tokens in Agents and repositories: read each time the panel opens (MCP-8). */
export type TokensState =
  | { kind: "loading" }
  | { kind: "offline" }
  | { kind: "failed" }
  | { kind: "ready"; tokens: AccessToken[] };

/** What Your new token has a setup for: coding agents, and a repository on GitHub that uploads (MCP-6). */
export type Agent = "claude" | "opencode" | "codex" | "github";

export const AGENTS: readonly Agent[] = ["claude", "opencode", "codex", "github"];

/**
 * The MCP server's address for the app's backend (MCP-9): `VITE_MCP_URL`,
 * with `{branch}` replaced by the backend's branch on a preview, such as
 * `pr-117-kivs` for `https://pr-117-kivs--notablia.backend.amplify.app`.
 */
export function mcpAddress(template: string, backendUrl: string): string {
  if (!template.includes("{branch}")) return template;
  const branch = new URL(backendUrl).hostname.split("--")[0] ?? "";
  return template.replace("{branch}", branch);
}

/**
 * An agent's setup with the address and the token filled in, or the command
 * that saves the token as a repository's secret (MCP-6, UP-12).
 */
export function agentSetup(agent: Agent, address: string, token: string): string {
  switch (agent) {
    case "claude":
      return `claude mcp add --transport http --scope user notablia ${address} --header "Authorization: Bearer ${token}"`;
    case "opencode":
      return `opencode mcp add notablia --url ${address} --header "Authorization=Bearer ${token}"`;
    case "codex":
      return [
        "[mcp_servers.notablia]",
        `url = "${address}"`,
        `http_headers = { "Authorization" = "Bearer ${token}" }`,
      ].join("\n");
    case "github":
      return `gh secret set NOTABLIA_TOKEN --body "${token}"`;
  }
}
