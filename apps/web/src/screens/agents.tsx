import { AccessTokensCard } from "@/components/access-tokens-card";
import { Screen } from "@/components/screen";
import type { AccessToken, TokensState } from "@/lib/access-tokens";
import { messages } from "@/messages/en";

type AgentsProps = {
  /** The access tokens, read each time this opens (MCP-8). */
  tokens: TokensState;
  /** What just happened to a token, such as a revoke (MCP-7). */
  notice: string | null;
  now: Date;
  onCreateToken: () => void;
  onRevokeToken: (token: AccessToken) => void;
};

/** **Agents and repositories** in the panel: the access tokens they write sources with (MCP-1). */
export function Agents({ tokens, notice, now, onCreateToken, onRevokeToken }: AgentsProps) {
  return (
    <Screen title={messages.accountMenu.agents}>
      <AccessTokensCard
        state={tokens}
        now={now}
        notice={notice}
        onCreate={onCreateToken}
        onRevoke={onRevokeToken}
      />
    </Screen>
  );
}
