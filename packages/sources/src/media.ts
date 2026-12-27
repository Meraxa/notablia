// The files of a feed's items: which sounds and pictures notablia takes, and whether the
// user has each file a feed of theirs names.
// docs/architecture/media.md (MEDIA-3, MEDIA-4, MEDIA-13)
import type { ContentError, DescribedVersion } from "./read-feed.ts";
import type { Store } from "./store.ts";

/** UP-7: a function URL takes 6 MB, with the file encoded as text. */
export const MAX_FILE_BYTES = 4 * 1024 * 1024;

/** MEDIA-3 */
export const MAX_IMAGE_BYTES = 2 * 1024 * 1024;

/** The most a feed's files take together (MEDIA-4), and a user's unused ones (UP-7). */
export const MAX_MEDIA_BYTES = 300 * 1024 * 1024;

/** Where the files are: a bucket, or a folder for the local stack. */
export interface MediaFiles {
  put(file: MediaFile): Promise<void>;
  /** A file's bytes; fails when it isn't there. */
  get(sha256: string): Promise<Uint8Array>;
  /** Deletes the files with these hashes, at most 1,000; one that isn't there is no error. */
  delete(hashes: readonly string[]): Promise<void>;
}

/** A file whose hash, type and size were checked. */
export interface MediaFile {
  sha256: string;
  type: string;
  bytes: Uint8Array;
}

/**
 * The type of a sound, recognized from its first bytes (MEDIA-3), or
 * undefined for anything else.
 */
export function soundType(bytes: Uint8Array): string | undefined {
  // The part of the file that names its format, one character per byte.
  const head = Buffer.from(bytes.subarray(0, 4096)).toString("latin1");
  if (head.startsWith("ID3") || isMp3Frame(bytes)) return "audio/mpeg";
  // The brands of MP4 files; a picture has others, such as avif.
  if (/^.{4}ftyp(?:M4A |M4B |mp4[12]|iso[m2-9]|dash)/s.test(head)) return "audio/mp4";
  if (head.startsWith("OggS") && head.startsWith("OpusHead", 28)) return "audio/ogg";
  if (head.startsWith("\x1a\x45\xdf\xa3") && head.includes("webm") && head.includes("A_OPUS")) {
    return "audio/webm";
  }
  return undefined;
}

/**
 * The type of a picture, recognized from its first bytes (MEDIA-3), or
 * undefined for anything else, an SVG included.
 */
export function imageType(bytes: Uint8Array): string | undefined {
  const head = Buffer.from(bytes.subarray(0, 16)).toString("latin1");
  if (head.startsWith("\x89PNG\r\n\x1a\n")) return "image/png";
  if (head.startsWith("\xff\xd8\xff")) return "image/jpeg";
  if (/^RIFF.{4}WEBP/s.test(head)) return "image/webp";
  if (/^.{4}ftypavif/s.test(head)) return "image/avif";
  return undefined;
}

/** The type of a file notablia takes, a picture or a sound, or undefined for any other. */
export function mediaType(bytes: Uint8Array): string | undefined {
  return imageType(bytes) ?? soundType(bytes);
}

/** Whether the bytes start with the header of an MPEG frame of layer III. */
function isMp3Frame([first = 0, second = 0, third = 0]: Uint8Array): boolean {
  const sync = first === 0xff && (second & 0xe0) === 0xe0;
  const version = (second >> 3) & 0b11;
  const layer = (second >> 1) & 0b11;
  const bitrate = third >> 4;
  const sampleRate = (third >> 2) & 0b11;
  return sync && version !== 1 && layer === 1 && bitrate !== 0b1111 && sampleRate !== 0b11;
}

/**
 * Why a hosted feed's files keep it from being stored: the user lacks one
 * (MEDIA-13), or they are too big together (MEDIA-4).
 */
export async function checkMedia(
  userId: string,
  { media }: DescribedVersion,
  store: Store,
): Promise<ContentError | undefined> {
  if (media.length === 0) return undefined;
  const sizes = await store.userMedia(userId, [...new Set(media.map(({ sha256 }) => sha256))]);
  const missing = media.find(({ sha256 }) => !sizes.has(sha256));
  if (missing) {
    const detail = `${missing.field}: notablia doesn't have this file. Upload it from its repository.`;
    return { error: "invalid", detail };
  }
  let total = 0;
  for (const bytes of sizes.values()) total += bytes;
  return total > MAX_MEDIA_BYTES ? { error: "too-big" } : undefined;
}
