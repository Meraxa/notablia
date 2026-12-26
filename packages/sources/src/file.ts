// A file the user chose: check it and store it as a new source from a file, or
// as a new version of one (HOST-2 to HOST-5, HOST-7, HOST-8).
// docs/architecture/hosted-sources.md, "The source function"
import { promisify } from "node:util";
import { gunzip } from "node:zlib";
import { compareVersions, isSilent } from "@notablia/feed";
import { MAX_BYTES } from "./fetch-feed.ts";
import { checkMedia } from "./media.ts";
import { describePreview, PREVIEWS_PER_HOUR, type Preview } from "./preview.ts";
import { type ContentError, describeVersion } from "./read-feed.ts";
import type { Store } from "./store.ts";

/** HOST-4 */
export const MAX_HOSTED_SOURCES = 50;

const gunzipped = promisify(gunzip);

export type FileError =
  /** `?feed=` names no hosted source the user added (HOST-7). */
  | { error: "not-found" }
  /** HOST-4 */
  | { error: "too-many-files" }
  | { error: "rate-limited" }
  | ContentError;

/** The preview of a file; for a new version, whether it was accepted at once (HOST-8). */
export type FilePreview = Preview & { accepted?: boolean };

export type FileResult = ({ ok: true } & FilePreview) | ({ ok: false } & FileError);

export interface FileDeps {
  store: Store;
  log?: (message: string, error: unknown) => void;
}

/** The file's text, or why it can't be read: decompressed up to 5 MB (FEED-3, SRC-4). */
export async function decompress(body: Uint8Array): Promise<string | ContentError> {
  try {
    return (await gunzipped(body, { maxOutputLength: MAX_BYTES })).toString("utf8");
  } catch (error) {
    return (error as NodeJS.ErrnoException).code === "ERR_BUFFER_TOO_LARGE"
      ? { error: "too-big" }
      : { error: "not-a-feed" };
  }
}

/**
 * Checks a gzip-compressed file and stores it for the user: as a new source,
 * or with `feedId` as a new version of that source from a file.
 */
export async function addFile(
  userId: string,
  body: Uint8Array,
  feedId: string | null,
  { store, log = console.error }: FileDeps,
): Promise<FileResult> {
  // Before the file is counted (HOST-4), waiting sources included (HOST-17).
  const hosted = await store.hostedSources(userId);
  let target: { subscriptionId: string; feedId: string; acceptedVersionId: string } | undefined;
  if (feedId !== null) {
    const found = hosted.find((source) => source.feedId === feedId);
    // A waiting source has no accepted copy for a file to update, and one
    // from a repository changes only there (UP-9).
    if (!found?.acceptedVersionId || found.origin === "repository")
      return { ok: false, error: "not-found" };
    target = { ...found, acceptedVersionId: found.acceptedVersionId };
  } else if (hosted.length >= MAX_HOSTED_SOURCES) {
    return { ok: false, error: "too-many-files" };
  }
  if (!(await store.recordPreview(userId, PREVIEWS_PER_HOUR))) {
    return { ok: false, error: "rate-limited" };
  }

  const text = await decompress(body);
  if (typeof text !== "string") return { ok: false, ...text };
  const described = await describeVersion(text, null, { etag: null, lastModified: null });
  if (!described.ok) {
    const { ok: _ok, ...error } = described;
    return { ok: false, ...error };
  }
  const { version } = described;

  // HOST-5: a file the user already has stores nothing.
  const same = target
    ? undefined
    : hosted.find((source) => source.contentHash === version.contentHash);
  if (same?.acceptedVersionId) {
    return {
      ok: true,
      ...describePreview(
        { feedId: same.feedId, versionId: same.acceptedVersionId },
        described,
        true,
      ),
    };
  }

  const lacking = await checkMedia(userId, described, store);
  if (lacking) return { ok: false, ...lacking };

  const stored = await store.storeVersion({
    ...version,
    owner: userId,
    ...(target ? { feedId: target.feedId } : {}),
  });
  let accepted: boolean | undefined;
  if (target) {
    accepted = await acceptIfSilent(
      target.subscriptionId,
      target.acceptedVersionId,
      stored.versionId,
      store,
    );
  }
  try {
    // After storing and accepting, so a version the new one replaced goes at once (HOST-9).
    await store.deleteUnusedFeedData();
  } catch (error) {
    log("deleting unused feed data failed", error);
  }

  return {
    ok: true,
    ...describePreview(stored, described, target !== undefined),
    ...(accepted === undefined ? {} : { accepted }),
  };
}

/**
 * HOST-8, MCP-16: a new version of a hosted source without new, changed or
 * removed items is accepted at once, as a check accepts a silent version
 * (UPD-6). Returns whether the source's accepted copy is the new version.
 */
export async function acceptIfSilent(
  subscriptionId: string,
  acceptedVersionId: string,
  versionId: string,
  store: Store,
): Promise<boolean> {
  if (versionId === acceptedVersionId) return true;
  const comparison = compareVersions(
    await store.versionItems(acceptedVersionId),
    await store.versionItems(versionId),
  );
  if (!isSilent(comparison)) return false;
  return store.acceptVersion(subscriptionId, acceptedVersionId, versionId, null);
}
