import type { TokensState } from "@/lib/access-tokens";
import { AccessTokensCard } from "./access-tokens-card";
import { SAMPLE_NOW, SAMPLE_TOKENS, TEN_TOKENS } from "./access-tokens-card.sample";

export default { title: "Components / Access tokens card" };

const noop = () => {};

function story(state: TokensState, notice: string | null = null) {
  return () => (
    <div className="max-w-md">
      <AccessTokensCard
        state={state}
        now={SAMPLE_NOW}
        notice={notice}
        onCreate={noop}
        onRevoke={noop}
      />
    </div>
  );
}

/** Tokens used today, never used and expired, newest first (MCP-1, MCP-5). */
export const WithTokens = story({ kind: "ready", tokens: SAMPLE_TOKENS });

/** No tokens yet (MCP-1). */
export const Empty = story({ kind: "ready", tokens: [] });

/** Ten tokens: Create a token is off (MCP-4). */
export const AtTheLimit = story({ kind: "ready", tokens: TEN_TOKENS });

/** A token was just revoked (MCP-7). */
export const Revoked = story(
  { kind: "ready", tokens: SAMPLE_TOKENS.slice(0, 2) },
  "opencode at work was revoked.",
);

/** Offline: no list and no button (MCP-8). */
export const Offline = story({ kind: "offline" });

/** The tokens couldn't be read. */
export const Failed = story({ kind: "failed" });

/** The tokens are being read. */
export const Loading = story({ kind: "loading" });
