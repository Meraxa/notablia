// The source function's HTTP interface, on web-standard Request and Response,
// so the Lambda and the local server share it.
// docs/architecture/sources.md, "The source function"
import { CHECK_EVERY_SECONDS, checkSources } from "./check.ts";
import { addFile, type FileError } from "./file.ts";
import { type PreviewError, previewSource } from "./preview.ts";
import type { FetchFeed } from "./read-feed.ts";
import type { Store } from "./store.ts";
import type { Caller, TokenVerifier } from "./token.ts";
import type { FetchPolicy } from "./url.ts";

export interface HandlerDeps {
  verifier: TokenVerifier;
  /** The store of the backend that issued the caller's token. */
  storeFor: (backend: string) => Store;
  fetchFeed: FetchFeed;
  policy?: FetchPolicy;
  /** The app origins the function answers from a browser. */
  isAllowedOrigin?: (origin: string) => boolean;
  log?: (message: string, error: unknown) => void;
}

const STATUS: Record<PreviewError["error"] | FileError["error"], number> = {
  "invalid-url": 400,
  "not-found": 404,
  "too-many-files": 409,
  "rate-limited": 429,
  "not-reachable": 422,
  "not-a-feed": 422,
  invalid: 422,
  "newer-format": 422,
  "too-big": 422,
};

function json(status: number, body: unknown): Response {
  return Response.json(body, { status, headers: { "cache-control": "no-store" } });
}

/** CORS for the app's origins: the app calls the function from the browser. */
function withCors(request: Request, response: Response, deps: HandlerDeps): Response {
  const origin = request.headers.get("origin");
  response.headers.append("vary", "origin");
  if (origin && deps.isAllowedOrigin?.(origin)) {
    response.headers.set("access-control-allow-origin", origin);
    response.headers.set("access-control-allow-methods", "POST");
    response.headers.set("access-control-allow-headers", "authorization, content-type");
    response.headers.set("access-control-max-age", "600");
  }
  return response;
}

export async function handleRequest(request: Request, deps: HandlerDeps): Promise<Response> {
  if (request.method === "OPTIONS") {
    return withCors(request, new Response(null, { status: 204 }), deps);
  }
  return withCors(request, await answer(request, deps), deps);
}

async function answer(request: Request, deps: HandlerDeps): Promise<Response> {
  const { pathname } = new URL(request.url);
  if (pathname === "/health" && request.method === "GET") return json(200, { ok: true });
  if (pathname !== "/preview" && pathname !== "/check" && pathname !== "/file") {
    return json(404, { error: "not-found" });
  }
  if (request.method !== "POST") return json(405, { error: "method-not-allowed" });

  const caller = await deps.verifier.verify(request.headers.get("authorization"));
  if (!caller) return json(401, { error: "unauthorized" });
  if (pathname === "/check") return check(caller, deps);
  if (pathname === "/file") return file(request, caller, deps);
  return preview(request, caller, deps);
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/**
 * POST /file: a gzip-compressed file as a new source from a file, or with
 * `?feed=` as a new version of one (hosted-sources.md, "The source function").
 */
async function file(request: Request, caller: Caller, deps: HandlerDeps): Promise<Response> {
  const feed = new URL(request.url).searchParams.get("feed");
  if (feed !== null && !UUID.test(feed)) return json(404, { error: "not-found" });
  try {
    const body = new Uint8Array(await request.arrayBuffer());
    const result = await addFile(caller.userId, body, feed, {
      store: deps.storeFor(caller.backend),
      ...(deps.log ? { log: deps.log } : {}),
    });
    if (result.ok) {
      const { ok: _ok, ...preview } = result;
      return json(200, preview);
    }
    const { ok: _ok, ...error } = result;
    return json(STATUS[error.error], error);
  } catch (error) {
    (deps.log ?? console.error)("file failed", error);
    return json(500, { error: "failed" });
  }
}

/**
 * POST /check: checks the caller's sources for updates and answers 204
 * (UPD-1 to UPD-6), or 429 within a minute of the caller's last check (UPD-24).
 */
async function check(caller: Caller, deps: HandlerDeps): Promise<Response> {
  try {
    const store = deps.storeFor(caller.backend);
    if (!(await store.recordCheck(caller.userId, CHECK_EVERY_SECONDS))) {
      return json(429, { error: "rate-limited" });
    }
    await checkSources(caller.userId, {
      store,
      fetchFeed: deps.fetchFeed,
      ...(deps.policy ? { policy: deps.policy } : {}),
      ...(deps.log ? { log: deps.log } : {}),
    });
    return new Response(null, { status: 204, headers: { "cache-control": "no-store" } });
  } catch (error) {
    (deps.log ?? console.error)("check failed", error);
    return json(500, { error: "failed" });
  }
}

async function preview(request: Request, caller: Caller, deps: HandlerDeps): Promise<Response> {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return json(400, { error: "invalid-url" });
  }
  const url =
    typeof body === "object" && body !== null ? (body as { url?: unknown }).url : undefined;

  try {
    const result = await previewSource(caller.userId, url, {
      store: deps.storeFor(caller.backend),
      fetchFeed: deps.fetchFeed,
      ...(deps.policy ? { policy: deps.policy } : {}),
      ...(deps.log ? { log: deps.log } : {}),
    });
    if (result.ok) {
      const { ok: _ok, ...preview } = result;
      return json(200, preview);
    }
    const { ok: _ok, ...error } = result;
    return json(STATUS[error.error], error);
  } catch (error) {
    (deps.log ?? console.error)("preview failed", error);
    return json(500, { error: "failed" });
  }
}
