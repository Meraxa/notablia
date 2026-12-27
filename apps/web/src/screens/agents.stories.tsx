import { SAMPLE_NOW, SAMPLE_TOKENS } from "@/components/access-tokens-card.sample";
import type { TokensState } from "@/lib/access-tokens";
import { Agents } from "./agents";
import { InPanel } from "./in-panel.sample";

export default { title: "Screens / Agents" };

const noop = () => {};

function story(tokens: TokensState, notice: string | null = null) {
  return () => (
    <InPanel>
      <Agents
        tokens={tokens}
        notice={notice}
        now={SAMPLE_NOW}
        onCreateToken={noop}
        onRevokeToken={noop}
      />
    </InPanel>
  );
}

/** Three access tokens (MCP-1). */
export const Default = story({ kind: "ready", tokens: SAMPLE_TOKENS });

export const WithoutTokens = story({ kind: "ready", tokens: [] });

export const Offline = story({ kind: "offline" });
