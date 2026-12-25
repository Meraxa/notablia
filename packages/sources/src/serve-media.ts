// Handing the user's files to their devices, many small ones in one answer.
// docs/architecture/media.md, "On the device" (MEDIA-9)
import { MAX_FILE_BYTES, soundType } from "./media.ts";
import type { Store } from "./store.ts";

/** The most files a device asks for at once (MEDIA-9). */
export const MAX_MEDIA_REQUEST = 200;

/** The most bytes of files in one answer: as much as the largest file may have. */
export const MAX_MEDIA_ANSWER_BYTES = MAX_FILE_BYTES;

const SHA256 = /^[0-9a-f]{64}$/;

/** What an answer holds, in the order of its bytes. */
export interface MediaHeader {
  files: { sha256: string; type: string; bytes: number }[];
  /** The files the user doesn't have, or notablia can't read right now. */
  missing: string[];
}

/** The hashes a request asks for, each once; undefined when it isn't a list of up to 200. */
export function requestedMedia(body: unknown): string[] | undefined {
  const files = (body as { files?: unknown } | null)?.files;
  if (!Array.isArray(files) || files.length === 0 || files.length > MAX_MEDIA_REQUEST) return;
  if (!files.every((hash): hash is string => typeof hash === "string" && SHA256.test(hash))) return;
  return [...new Set(files)];
}

/**
 * The files the user has among `hashes`, as many of the first ones as fit
 * into an answer: the length of the header as 4 bytes, the header as JSON,
 * and the files' bytes one after the other. A file that is neither in the
 * header's `files` nor `missing` didn't fit, and is asked for again.
 */
export async function serveMedia(
  userId: string,
  hashes: readonly string[],
  store: Store,
  log: (message: string, error: unknown) => void = console.error,
): Promise<Uint8Array<ArrayBuffer>> {
  const sizes = await store.userMedia(userId, hashes);
  const header: MediaHeader = { files: [], missing: [] };
  const fitting: string[] = [];
  let total = 0;
  for (const sha256 of hashes) {
    const size = sizes.get(sha256);
    if (size === undefined) header.missing.push(sha256);
    else if (total + size <= MAX_MEDIA_ANSWER_BYTES) {
      fitting.push(sha256);
      total += size;
    }
  }
  const read = await Promise.all(
    fitting.map((sha256) =>
      store.readMedia(sha256).catch((error: unknown) => {
        // One unreadable file doesn't keep the others from the device.
        log(`reading media/${sha256} failed`, error);
        return null;
      }),
    ),
  );
  const parts: Uint8Array[] = [];
  for (const [index, sha256] of fitting.entries()) {
    const bytes = read[index];
    const type = bytes ? soundType(bytes) : undefined;
    if (!bytes || !type) {
      header.missing.push(sha256);
      continue;
    }
    header.files.push({ sha256, type, bytes: bytes.length });
    parts.push(bytes);
  }
  const json = Buffer.from(JSON.stringify(header));
  const length = Buffer.alloc(4);
  length.writeUInt32BE(json.length);
  return new Uint8Array(Buffer.concat([length, json, ...parts]));
}
