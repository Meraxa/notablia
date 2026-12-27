// The sounds and pictures on the device, in the browser's Cache Storage and not in the
// database: when files fill the disk, the browser refuses the next one here,
// but in IndexedDB it may drop the whole database, answers included
// (docs/architecture/media.md, "On the device"). The database's `media` table
// says which files are here.

const CACHE = "notablia-media";
const PATH = "/media/";

/** A sound or a picture of an accepted version, once for all items that use it (MEDIA-10). */
export interface MediaFile {
  sha256: string;
  /** Such as `audio/mpeg` or `image/webp`. */
  type: string;
  bytes: ArrayBuffer;
}

/** Stores files; resolves to the hashes of those the device had room for (MEDIA-15). */
export async function storeFiles(files: readonly MediaFile[]): Promise<string[]> {
  let cache: Cache;
  try {
    cache = await caches.open(CACHE);
  } catch {
    return [];
  }
  const results = await Promise.allSettled(
    files.map(({ sha256, type, bytes }) =>
      cache.put(PATH + sha256, new Response(bytes, { headers: { "content-type": type } })),
    ),
  );
  return files.flatMap(({ sha256 }, i) => (results[i]?.status === "fulfilled" ? [sha256] : []));
}

/** The hashes of every file on the device. */
export async function storedFiles(): Promise<string[]> {
  if (!(await caches.has(CACHE))) return [];
  const requests = await (await caches.open(CACHE)).keys();
  return requests.map(({ url }) => new URL(url).pathname.slice(PATH.length));
}

/** A file with its type, or null when it isn't on the device. */
export async function readFile(sha256: string): Promise<Blob | null> {
  return (await find(sha256))?.blob() ?? null;
}

/** Whether a file is really on the device, whatever the `media` table says. */
export async function hasFile(sha256: string): Promise<boolean> {
  return (await find(sha256)) !== undefined;
}

async function find(sha256: string): Promise<Response | undefined> {
  if (!(await caches.has(CACHE))) return undefined;
  return (await caches.open(CACHE)).match(PATH + sha256);
}

export async function deleteFiles(hashes: readonly string[]): Promise<void> {
  const cache = await caches.open(CACHE);
  await Promise.all(hashes.map((sha256) => cache.delete(PATH + sha256)));
}

/** Deletes every file, after a sign-out while some were being stored (ACC-10). */
export async function deleteAllFiles(): Promise<void> {
  await caches.delete(CACHE);
}
