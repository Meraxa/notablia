// The media files in a folder, for the local stack
// (docs/architecture/media.md, "Storage").
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import type { MediaFiles } from "@notablia/sources";

export function folderMedia(folder: string): MediaFiles {
  return {
    async put({ sha256, bytes }) {
      await mkdir(folder, { recursive: true });
      await writeFile(join(folder, sha256), bytes);
    },
    get: (sha256) => readFile(join(folder, sha256)),
    async delete(hashes) {
      await Promise.all(hashes.map((sha256) => rm(join(folder, sha256), { force: true })));
    },
  };
}
