import { CopyField } from "./copy-field";

export default { title: "Components / Copy field" };

const TOKEN = "notablia_77d3427b1b7b33fa2fdf6b7b5425f8caad75f350e8fb3421d9bebc65d40a59d1";

/** A token on one line, wrapped where it doesn't fit (MCP-3). */
export const Token = () => (
  <div className="max-w-md">
    <CopyField value={TOKEN} copyLabel="Copy your token" />
  </div>
);

/** Several lines, such as Codex's setup (MCP-6). */
export const Lines = () => (
  <div className="max-w-md">
    <CopyField
      value={[
        "[mcp_servers.notablia]",
        'url = "https://mcp.notablia.dev/mcp"',
        `http_headers = { "Authorization" = "Bearer ${TOKEN}" }`,
      ].join("\n")}
      copyLabel="Copy the setup for Codex"
    />
  </div>
);
