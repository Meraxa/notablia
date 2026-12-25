import { Navigation } from "@/components/navigation";
import type { Agent } from "@/lib/access-tokens";
import { NewToken } from "./new-token";

export default { title: "Screens / Your new token" };

const noop = () => {};
const TOKEN = "notablia_77d3427b1b7b33fa2fdf6b7b5425f8caad75f350e8fb3421d9bebc65d40a59d1";

function story(agent: Agent) {
  return () => (
    <Navigation current="account" onSelect={noop}>
      <NewToken
        token={TOKEN}
        address="https://mcp.notablia.dev/mcp"
        agent={agent}
        onAgentChange={noop}
        onDone={noop}
      />
    </Navigation>
  );
}

/** The token and Claude Code's setup (MCP-3, MCP-6). */
export const ClaudeCode = story("claude");

/** opencode's setup (MCP-6). */
export const Opencode = story("opencode");

/** Codex's lines for its configuration file (MCP-6). */
export const Codex = story("codex");

/** A repository that uploads: its secret, with a terminal or without (MCP-6, UP-12). */
export const GitHub = story("github");
