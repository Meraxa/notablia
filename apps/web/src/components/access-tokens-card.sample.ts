import type { AccessToken } from "@/lib/access-tokens";

// Sample tokens for the stories of the Access tokens card and the Account
// screen, on a fixed day, so their screenshots don't change with the date.

/** The day the samples are seen on: 19 December 2026, at noon. */
export const SAMPLE_NOW = new Date(2026, 11, 19, 12);

/** One used today, one never used that expires in a year, one expired (MCP-1, MCP-5). */
export const SAMPLE_TOKENS: AccessToken[] = [
  {
    id: "t3",
    name: "Codex at work",
    createdAt: new Date(2026, 11, 19, 9),
    expiresAt: new Date(2027, 11, 19, 9),
    lastUsedAt: null,
  },
  {
    id: "t2",
    name: "Claude Code on my laptop",
    createdAt: new Date(2026, 11, 2, 18),
    expiresAt: new Date(2027, 2, 2, 18),
    lastUsedAt: new Date(2026, 11, 19, 8),
  },
  {
    id: "t1",
    name: "opencode at work",
    createdAt: new Date(2026, 8, 19, 10),
    expiresAt: new Date(2026, 11, 18, 10),
    lastUsedAt: new Date(2026, 11, 12, 16),
  },
];

/** Ten tokens that haven't expired: the limit (MCP-4). */
export const TEN_TOKENS: AccessToken[] = Array.from({ length: 10 }, (_, index) => ({
  id: `l${index}`,
  name: `Agent ${10 - index}`,
  createdAt: new Date(2026, 11, 10 - index, 9),
  expiresAt: new Date(2027, 2, 10 - index, 9),
  lastUsedAt: index % 2 === 0 ? new Date(2026, 11, 18, 9) : null,
}));
