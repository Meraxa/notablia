import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client";

// The MCP SDK's client stands in for a coding agent (docs/architecture/mcp-server.md).

/** Connects the MCP SDK's client, as a coding agent does with the setup's address and token. */
export async function connect(address: string, token: string) {
  const client = new Client({ name: "e2e-agent", version: "1.0.0" });
  await client.connect(
    new StreamableHTTPClientTransport(new URL(address), {
      requestInit: { headers: { authorization: `Bearer ${token}` } },
    }),
  );
  return client;
}

/** Calls a tool; resolves to its JSON answer, or throws its error's words. */
export async function call(client: Client, name: string, args: Record<string, unknown> = {}) {
  const result = await client.callTool({ name, arguments: args });
  const [first] = result.content as Array<{ text: string }>;
  if (result.isError) throw new Error(first?.text);
  return JSON.parse(first?.text ?? "null");
}
