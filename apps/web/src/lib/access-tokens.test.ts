import { describe, expect, it } from "vitest";
import { messages } from "@/messages/en";
import { type AccessToken, agentSetup, canCreateToken, mcpAddress } from "./access-tokens";

const NOW = new Date(2026, 11, 19, 12);
const detail = messages.accessTokens.detail;

describe("MCP-1, MCP-5: a token's line", () => {
  it("gives the days, and today for a token used today", () => {
    expect(
      detail(
        {
          createdAt: new Date(2026, 11, 19, 9),
          lastUsedAt: new Date(2026, 11, 19, 0, 5),
          expiresAt: new Date(2027, 2, 19, 9),
        },
        NOW,
      ),
    ).toBe("Created 19 December · Last used today · Expires 19 March");
  });

  it("says Never used, and the day of an earlier use", () => {
    const token = { createdAt: new Date(2026, 11, 2), expiresAt: new Date(2027, 2, 2) };
    expect(detail({ ...token, lastUsedAt: null }, NOW)).toBe(
      "Created 2 December · Never used · Expires 2 March",
    );
    expect(detail({ ...token, lastUsedAt: new Date(2026, 11, 18, 23, 59) }, NOW)).toBe(
      "Created 2 December · Last used 18 December · Expires 2 March",
    );
  });

  it("adds the year to a day a year or more away, before or after", () => {
    // Created this morning for a year: its expiry is a year away to the day, though fewer hours.
    expect(
      detail(
        {
          createdAt: new Date(2026, 11, 19, 9),
          lastUsedAt: null,
          expiresAt: new Date(2027, 11, 19, 9),
        },
        NOW,
      ),
    ).toBe("Created 19 December · Never used · Expires 19 December 2027");
    expect(
      detail(
        {
          createdAt: new Date(2025, 11, 19),
          lastUsedAt: new Date(2025, 11, 20),
          expiresAt: new Date(2027, 11, 18),
        },
        NOW,
      ),
    ).toBe("Created 19 December 2025 · Last used 20 December · Expires 18 December");
  });

  it("says when an expired token expired", () => {
    expect(
      detail(
        {
          createdAt: new Date(2026, 8, 19),
          lastUsedAt: new Date(2026, 11, 12),
          expiresAt: new Date(2026, 11, 18),
        },
        NOW,
      ),
    ).toBe("Created 19 September · Last used 12 December · Expired on 18 December");
  });
});

describe("MCP-4, MCP-5: the limit", () => {
  const token = (expiresAt: Date, index: number): AccessToken => ({
    id: `t${index}`,
    name: "Agent",
    createdAt: new Date(2026, 11, 1),
    expiresAt,
    lastUsedAt: null,
  });
  const valid = Array.from({ length: 10 }, (_, i) => token(new Date(2027, 0, 1), i));

  it("allows a token below 10 that haven't expired", () => {
    expect(canCreateToken(valid.slice(1), NOW)).toBe(true);
    expect(canCreateToken(valid, NOW)).toBe(false);
  });

  it("doesn't count expired tokens", () => {
    const expired = [...valid.slice(1), token(NOW, 10), token(new Date(2026, 11, 1), 11)];
    expect(canCreateToken(expired, NOW)).toBe(true);
  });
});

describe("MCP-9: the server's address", () => {
  it("is VITE_MCP_URL as it is for production and the local stack", () => {
    expect(
      mcpAddress("https://mcp.notablia.dev/mcp", "https://prod--notablia.backend.amplify.app"),
    ).toBe("https://mcp.notablia.dev/mcp");
    expect(mcpAddress("http://localhost:3002/mcp", "http://localhost:3000")).toBe(
      "http://localhost:3002/mcp",
    );
  });

  it("fills in a preview's branch from its backend", () => {
    expect(
      mcpAddress(
        "https://abc.lambda-url.eu-west-1.on.aws/mcp/{branch}",
        "https://pr-117-kivs--notablia.backend.amplify.app",
      ),
    ).toBe("https://abc.lambda-url.eu-west-1.on.aws/mcp/pr-117-kivs");
  });
});

describe("MCP-6: the setups", () => {
  const address = "https://mcp.notablia.dev/mcp";
  const token = "notablia_0123";

  it("has Claude Code's and opencode's commands", () => {
    expect(agentSetup("claude", address, token)).toBe(
      'claude mcp add --transport http --scope user notablia https://mcp.notablia.dev/mcp --header "Authorization: Bearer notablia_0123"',
    );
    expect(agentSetup("opencode", address, token)).toBe(
      'opencode mcp add notablia --url https://mcp.notablia.dev/mcp --header "Authorization=Bearer notablia_0123"',
    );
  });

  it("has Codex's lines", () => {
    expect(agentSetup("codex", address, token).split("\n")).toEqual([
      "[mcp_servers.notablia]",
      'url = "https://mcp.notablia.dev/mcp"',
      'http_headers = { "Authorization" = "Bearer notablia_0123" }',
    ]);
  });
});
