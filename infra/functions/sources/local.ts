// The source function as a small Node server for the local stack, on port
// 3002 (docs/architecture/sources.md). Run it with `pnpm sources:local` in
// infra/ while `aws amplifygen3 local run` serves the backend on port 3001.
import { createServer, type IncomingMessage } from "node:http";
import { handleRequest } from "@notablia/sources";
import { list, sourcesDeps } from "./deps.ts";

const PORT = Number(process.env.PORT ?? 3002);
const backends = list(process.env.SOURCES_BACKENDS ?? "http://localhost:3001");

const deps = sourcesDeps({
  backends,
  origins: list(
    process.env.SOURCES_ALLOWED_ORIGINS ?? "http://localhost:5173,http://localhost:4173",
  ),
  // The local stack accepts any SigV4 signature as service_role.
  credentials: async () => ({ accessKeyId: "local", secretAccessKey: "local" }),
  policy: { allowLocalFeeds: process.env.SOURCES_ALLOW_LOCAL_FEEDS === "1" },
});

async function toRequest(req: IncomingMessage): Promise<Request> {
  const chunks: Buffer[] = [];
  for await (const chunk of req) chunks.push(chunk as Buffer);
  const headers = new Headers();
  for (const [name, value] of Object.entries(req.headers)) {
    if (typeof value === "string") headers.set(name, value);
  }
  const hasBody = req.method !== "GET" && req.method !== "HEAD";
  return new Request(new URL(req.url ?? "/", `http://localhost:${PORT}`), {
    method: req.method ?? "GET",
    headers,
    ...(hasBody ? { body: Buffer.concat(chunks) } : {}),
  });
}

const server = createServer(async (req, res) => {
  const response = await handleRequest(await toRequest(req), deps);
  res.statusCode = response.status;
  response.headers.forEach((value, name) => {
    res.setHeader(name, value);
  });
  res.end(Buffer.from(await response.arrayBuffer()));
});

server.listen(PORT, () => {
  console.log(`sources: http://localhost:${PORT}, accepting tokens from ${backends.join(", ")}`);
  if (deps.policy?.allowLocalFeeds) console.log("sources: fetching http feeds on localhost");
});
