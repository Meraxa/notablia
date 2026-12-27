// Uploads from private repositories: which files the user still has to send,
// taking one, and storing the feed as a version of their source.
// docs/architecture/uploads.md, "The function" (UP-5 to UP-11, UP-13)
import { createHash } from "node:crypto";
import { MAX_ITEMS } from "@notablia/feed";
import { AGENT_WRITES_PER_HOUR, describeContentError, MESSAGES } from "./agent.ts";
import { decompress, MAX_HOSTED_SOURCES } from "./file.ts";
import { accessTokenHash, TOKEN_MESSAGE } from "./mcp.ts";
import {
  checkMedia,
  MAX_FILE_BYTES,
  MAX_IMAGE_BYTES,
  MAX_MEDIA_BYTES,
  mediaType,
} from "./media.ts";
import { describeVersion } from "./read-feed.ts";
import type { Store } from "./store.ts";

/** `/upload`, `/upload/files` and `/upload/files/<sha256>`. */
export const UPLOAD_PATH = /^\/upload(?:\/(files)(?:\/([0-9a-f]{64}))?)?$/;

const SHA256 = /^[0-9a-f]{64}$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/** What the tool shows when something keeps the upload from being taken. */
export const UPLOAD_MESSAGES = {
  noSource: "None of your sources has this ID. Delete notablia.json to choose one again.",
  limit:
    "You have 50 sources from files, agents and repositories, the most notablia keeps for now. Remove one in the app first.",
  hashes: `Send { "files": [...] } with up to ${MAX_ITEMS.toLocaleString("en")} SHA-256 hashes.`,
  hash: "The file isn't the one its hash names.",
  fileTooBig: "The file is larger than 4 MB.",
  imageTooBig: "The picture is larger than 2 MB.",
  otherType:
    "The file is neither a sound (MP3, M4A, Ogg Opus or WebM Opus) nor a picture (AVIF, WebP, PNG or JPEG).",
  full: "You uploaded 300 MB of files that no source uses yet. Upload the feed that uses them, or try again tomorrow.",
  busy: "notablia is deleting an unused copy of this file. Try again in a moment.",
  failed: "notablia can't be reached right now. Please try again.",
} as const;

export interface UploadDeps {
  /** The store of the backend the upload is for (UP-5). */
  store: Store;
  log?: (message: string, error: unknown) => void;
}

function answer(status: number, body: unknown, headers: Record<string, string> = {}): Response {
  return Response.json(body, { status, headers: { "cache-control": "no-store", ...headers } });
}

const refuse = (status: number, message: string) => answer(status, { error: message });

/** Answers one request below `/upload`, for the owner of its access token (UP-5). */
export async function serveUpload(request: Request, deps: UploadDeps): Promise<Response> {
  const { pathname, searchParams } = new URL(request.url);
  const [, files, sha256] = UPLOAD_PATH.exec(pathname) ?? [];
  const tokenHash = accessTokenHash(request.headers.get("authorization"));
  const userId = tokenHash ? await deps.store.accessTokenOwner(tokenHash) : null;
  if (!userId) return answer(401, { error: TOKEN_MESSAGE }, { "www-authenticate": "Bearer" });

  const { method } = request;
  if (sha256) {
    if (method === "PUT") return putFile(userId, sha256, await body(request), deps);
  } else if (files) {
    if (method === "POST") return missingFiles(userId, await body(request), deps);
  } else if (method === "GET") {
    return listSources(userId, deps);
  } else if (method === "POST") {
    const review = searchParams.get("review") === "1";
    return storeFeed(userId, await body(request), searchParams.get("source"), review, deps);
  }
  return refuse(405, "Method not allowed.");
}

async function body(request: Request): Promise<Uint8Array> {
  return new Uint8Array(await request.arrayBuffer());
}

/** The sources an upload can update, for the tool's question (UP-3). */
async function listSources(userId: string, { store }: UploadDeps): Promise<Response> {
  const sources = await store.hostedSources(userId);
  return answer(200, {
    sources: sources.map(({ feedId, title, origin, acceptedVersionId, policyCounts }) => ({
      id: feedId,
      title,
      origin,
      added: acceptedVersionId !== null,
      items: Object.values(policyCounts).reduce((sum, count) => sum + count, 0),
    })),
  });
}

/** UP-6 */
async function missingFiles(
  userId: string,
  bytes: Uint8Array,
  { store }: UploadDeps,
): Promise<Response> {
  let files: unknown;
  try {
    files = (JSON.parse(Buffer.from(bytes).toString("utf8")) as { files?: unknown } | null)?.files;
  } catch {
    return refuse(400, UPLOAD_MESSAGES.hashes);
  }
  if (
    !Array.isArray(files) ||
    files.length > MAX_ITEMS ||
    !files.every((hash): hash is string => typeof hash === "string" && SHA256.test(hash))
  ) {
    return refuse(400, UPLOAD_MESSAGES.hashes);
  }
  const hashes = [...new Set(files)];
  const has = hashes.length > 0 ? await store.userMedia(userId, hashes) : new Map();
  return answer(200, { missing: hashes.filter((hash) => !has.has(hash)) });
}

/** UP-7 */
async function putFile(
  userId: string,
  sha256: string,
  bytes: Uint8Array,
  { store }: UploadDeps,
): Promise<Response> {
  if (bytes.length > MAX_FILE_BYTES) return refuse(413, UPLOAD_MESSAGES.fileTooBig);
  if (createHash("sha256").update(bytes).digest("hex") !== sha256) {
    return refuse(422, UPLOAD_MESSAGES.hash);
  }
  const type = mediaType(bytes);
  if (!type) return refuse(422, UPLOAD_MESSAGES.otherType);
  if (type.startsWith("image/") && bytes.length > MAX_IMAGE_BYTES) {
    return refuse(413, UPLOAD_MESSAGES.imageTooBig);
  }
  switch (await store.storeMedia(userId, { sha256, type, bytes }, MAX_MEDIA_BYTES)) {
    case "stored":
      return new Response(null, { status: 204, headers: { "cache-control": "no-store" } });
    case "full":
      return refuse(409, UPLOAD_MESSAGES.full);
    case "busy":
      return refuse(503, UPLOAD_MESSAGES.busy);
  }
}

/** UP-8; with `review`, the version waits for the user (UP-13). */
async function storeFeed(
  userId: string,
  bytes: Uint8Array,
  source: string | null,
  review: boolean,
  { store, log = console.error }: UploadDeps,
): Promise<Response> {
  if (!(await store.recordAgentWrite(userId, AGENT_WRITES_PER_HOUR))) {
    return refuse(429, MESSAGES.tooMany);
  }
  const hosted = await store.hostedSources(userId);
  if (source !== null) {
    if (!UUID.test(source) || !hosted.some(({ feedId }) => feedId === source)) {
      return refuse(404, UPLOAD_MESSAGES.noSource);
    }
  } else if (hosted.length >= MAX_HOSTED_SOURCES) {
    return refuse(409, UPLOAD_MESSAGES.limit);
  }

  const text = await decompress(bytes);
  if (typeof text !== "string") return refuse(422, describeContentError(text));
  const described = await describeVersion(text, null, { etag: null, lastModified: null });
  if (!described.ok) return refuse(422, describeContentError(described));
  const lacking = await checkMedia(userId, described, store);
  if (lacking) return refuse(422, describeContentError(lacking));

  const { feedId, result, changes } = await store.storeUpload(
    {
      ...described.version,
      owner: userId,
      ...(source === null ? {} : { feedId: source }),
    },
    review,
  );
  try {
    await store.deleteUnusedFeedData();
  } catch (error) {
    log("deleting unused feed data failed", error);
  }
  return answer(200, { source: feedId, title: described.version.title, result, ...changes });
}
