import { useRef, useState } from "react";
import { Card } from "@/components/card";
import { ExternalLink } from "@/components/external-link";
import { Heading } from "@/components/heading";
import { List } from "@/components/list";
import { Notice } from "@/components/notice";
import { RevokeDialog } from "@/components/revoke-dialog";
import { Text } from "@/components/text";
import { Button } from "@/components/ui/button";
import {
  type AccessToken,
  CONNECT_AN_AGENT,
  canCreateToken,
  type TokensState,
} from "@/lib/access-tokens";
import { messages } from "@/messages/en";

type AccessTokensCardProps = {
  state: TokensState;
  /** Today, for the dates and which tokens expired (MCP-1, MCP-5). */
  now: Date;
  /** What just happened, such as a revoked token (MCP-7). */
  notice: string | null;
  onCreate: () => void;
  /** Called once the user confirms in the Revoke dialog. */
  onRevoke: (token: AccessToken) => void;
};

/**
 * The Access tokens card in Agents and repositories (MCP-1): what tokens are for,
 * "How to connect an agent", the user's tokens newest first with their dates
 * and **Revoke** (MCP-5, MCP-7), and **Create a token**, off at the limit
 * (MCP-4). Offline, it says so instead of the list and the button (MCP-8).
 * After a revoke, the focus goes to the list, as the token's button is gone.
 */
export function AccessTokensCard({
  state,
  now,
  notice,
  onCreate,
  onRevoke,
}: AccessTokensCardProps) {
  const m = messages.accessTokens;
  // The token stays while the dialog closes, so its name doesn't vanish first.
  const [revoking, setRevoking] = useState<AccessToken | null>(null);
  const [asking, setAsking] = useState(false);
  const confirmed = useRef(false);
  const tokens = useRef<HTMLDivElement>(null);
  const atLimit = state.kind === "ready" && !canCreateToken(state.tokens, now);

  return (
    <Card>
      <Heading>{m.title}</Heading>
      <Text tone="muted" size="sm">
        {m.intro}
      </Text>
      <ExternalLink href={CONNECT_AN_AGENT}>{m.help}</ExternalLink>
      {notice && <Notice>{notice}</Notice>}
      {state.kind === "loading" && (
        <div role="status">
          <Text tone="muted" size="sm">
            {m.loading}
          </Text>
        </div>
      )}
      {state.kind === "offline" && <Notice>{m.offline}</Notice>}
      {state.kind === "failed" && <Notice>{m.failed}</Notice>}
      {state.kind === "ready" && (
        <div ref={tokens} tabIndex={-1} className="grid gap-4">
          {state.tokens.length === 0 ? (
            <Text tone="muted">{m.empty}</Text>
          ) : (
            <List>
              {state.tokens.map((token) => (
                <li
                  key={token.id}
                  className="flex items-start justify-between gap-4 py-3 first:pt-0 last:pb-0"
                >
                  <div className="grid gap-1">
                    <Text weight="semibold">{token.name}</Text>
                    <Text tone="muted" size="sm">
                      {m.detail(token, now)}
                    </Text>
                  </div>
                  <Button
                    className="shrink-0"
                    aria-label={m.revokeLabel(token.name)}
                    onClick={() => {
                      confirmed.current = false;
                      setRevoking(token);
                      setAsking(true);
                    }}
                  >
                    {m.revoke}
                  </Button>
                </li>
              ))}
            </List>
          )}
          <Button className="w-full" disabled={atLimit} onClick={onCreate}>
            {m.create}
          </Button>
          {atLimit && (
            <Text tone="muted" size="sm">
              {m.limit}
            </Text>
          )}
        </div>
      )}
      <RevokeDialog
        open={asking}
        onOpenChange={setAsking}
        name={revoking?.name ?? ""}
        onRevoke={() => {
          confirmed.current = true;
          if (revoking) onRevoke(revoking);
        }}
        onCloseAutoFocus={(event) => {
          if (!confirmed.current) return;
          event.preventDefault();
          tokens.current?.focus();
        }}
      />
    </Card>
  );
}
