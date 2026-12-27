import { Card } from "@/components/card";
import { CopyField } from "@/components/copy-field";
import { ExternalLink } from "@/components/external-link";
import { Heading } from "@/components/heading";
import { Screen } from "@/components/screen";
import { Text } from "@/components/text";
import { Button } from "@/components/ui/button";
import { SegmentedControl } from "@/components/ui/segmented-control";
import {
  AGENTS,
  type Agent,
  agentSetup,
  CONNECT_AN_AGENT,
  UPLOAD_A_REPOSITORY,
} from "@/lib/access-tokens";
import { messages } from "@/messages/en";

type NewTokenProps = {
  token: string;
  /** The MCP server's address for the app's backend (MCP-9). */
  address: string;
  agent: Agent;
  onAgentChange: (agent: Agent) => void;
  /** **Done** and **Back** both return to Agents and repositories; the token is gone then (MCP-3). */
  onDone: () => void;
};

const AGENT_OPTIONS = AGENTS.map((agent) => ({
  value: agent,
  label: messages.newToken.agents[agent],
}));

/**
 * Your new token (MCP-3): the token, shown this once, with **Copy**, and the
 * setup of the chosen agent, or of a repository that uploads, with the address
 * and the token filled in (MCP-6).
 */
export function NewToken({ token, address, agent, onAgentChange, onDone }: NewTokenProps) {
  const m = messages.newToken;
  return (
    <Screen title={m.title} onBack={onDone}>
      <Card>
        <Heading>{m.token}</Heading>
        <Text>{m.copyNow}</Text>
        <CopyField value={token} copyLabel={m.copyToken} />
      </Card>
      <Card>
        <Heading>{m.connect}</Heading>
        <SegmentedControl
          label={m.agent}
          options={AGENT_OPTIONS}
          value={agent}
          onValueChange={onAgentChange}
        />
        <Text tone="muted" size="sm">
          {m.hints[agent]}
        </Text>
        {/* A new agent's setup starts with Copy, not with "Copied". */}
        <CopyField
          key={agent}
          value={agentSetup(agent, address, token)}
          copyLabel={m.copySetup(m.agents[agent])}
        />
        {agent === "github" ? (
          <ExternalLink href={UPLOAD_A_REPOSITORY}>{m.uploadHelp}</ExternalLink>
        ) : (
          <ExternalLink href={CONNECT_AN_AGENT}>{messages.accessTokens.help}</ExternalLink>
        )}
      </Card>
      <Button variant="primary" className="w-full" onClick={onDone}>
        {m.done}
      </Button>
    </Screen>
  );
}
