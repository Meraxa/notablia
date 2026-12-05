// The source function as a small Node server for the local stack, on port
// 3002 (docs/architecture/sources.md). Run it with `pnpm sources:local` in
// infra/ while `aws amplifygen3 local run` serves the backend on port 3001.
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { handleRequest } from "@notablia/sources";
import { list, sourcesDeps } from "./deps.ts";

const PORT = Number(process.env.PORT ?? 3002);
const backends = list(process.env.SOURCES_BACKENDS ?? "http://localhost:3001");
const origins = new Set(
  list(process.env.SOURCES_ALLOWED_ORIGINS ?? "http://localhost:5173,http://localhost:4173"),
);

const deps = sourcesDeps({
  backends,
  // The local stack accepts any SigV4 signature as service_role.
  credentials: async () => ({ accessKeyId: "local", secretAccessKey: "local" }),
  policy: { allowLocalFeeds: process.env.SOURCES_ALLOW_LOCAL_FEEDS === "1" },
});

/** CORS for the app's origins; the deployed function URL does the same in its own settings. */
function cors(req: IncomingMessage, res: ServerResponse): void {
  const origin = req.headers.origin;
  if (origin && origins.has(origin)) {
    res.setHeader("access-control-allow-origin", origin);
    res.setHeader("access-control-allow-methods", "POST");
    res.setHeader("access-control-allow-headers", "authorization, content-type");
    res.setHeader("access-control-max-age", "600");
    res.setHeader("vary", "origin");
  }
}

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
  cors(req, res);
  if (req.method === "OPTIONS") {
    res.writeHead(204).end();
    return;
  }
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
