import { useState } from "react";
import { type Agent, createAccessToken, mcpAddress, type TokenDays } from "@/lib/access-tokens";
import { messages } from "@/messages/en";
import { CreateToken } from "@/screens/create-token";
import { NewToken } from "@/screens/new-token";

/** The MCP server's address for this build's backend (MCP-9). */
const ADDRESS = mcpAddress(import.meta.env.VITE_MCP_URL, import.meta.env.AMPLIFY_BACKEND_URL);

/**
 * Create a token, then Your new token in its place (MCP-2, MCP-3). The token
 * lives only in this component's state: leaving the screen in any way, with
 * **Done**, **Back** or the browser's back button, unmounts it and forgets
 * the token.
 */
export function CreateTokenFlow({ online, onLeave }: { online: boolean; onLeave: () => void }) {
  const [name, setName] = useState("");
  const [days, setDays] = useState<TokenDays>("90");
  const [nameMissing, setNameMissing] = useState(false);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [agent, setAgent] = useState<Agent>("claude");

  async function create() {
    const trimmed = name.trim();
    setNameMissing(trimmed === "");
    if (trimmed === "") return;
    setCreating(true);
    setError(null);
    const result = await createAccessToken(trimmed, days).catch(
      () => ({ ok: false, error: "failed" }) as const,
    );
    setCreating(false);
    if (result.ok) setToken(result.token);
    else
      setError(
        result.error === "limit" ? messages.accessTokens.limit : messages.accessTokens.failed,
      );
  }

  if (token) {
    return (
      <NewToken
        token={token}
        address={ADDRESS}
        agent={agent}
        onAgentChange={setAgent}
        onDone={onLeave}
      />
    );
  }
  return (
    <CreateToken
      name={name}
      onNameChange={setName}
      days={days}
      onDaysChange={setDays}
      nameMissing={nameMissing}
      creating={creating}
      error={error}
      offline={!online}
      onCreate={() => void create()}
      onBack={onLeave}
    />
  );
}
