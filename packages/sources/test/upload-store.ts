// What the tests of uploads share: a store in memory, and an access token for it.
import { createHash } from "node:crypto";
import type { HostedSource, MediaFile, Store, VersionToStore } from "../src/index.ts";
import { NO_AGENTS, NO_MEDIA } from "./stores.ts";

export const USER = "u1";
export const TOKEN = `notablia_${"ab".repeat(32)}`;
/** The feed ID a new source gets. */
export const FEED = "11111111-2222-4333-8444-555555555555";

export const sha = (bytes: Uint8Array) => createHash("sha256").update(bytes).digest("hex");
/** An MP3 as notablia recognizes one, by its first bytes (MEDIA-3). */
export const mp3 = (text: string) => new Uint8Array(Buffer.from(`ID3${text}`));

/** A WebP as notablia recognizes one. */
export const webp = (text: string) => new Uint8Array(Buffer.from(`RIFF0000WEBP${text}`));

export function memoryStore({
  hosted = [] as HostedSource[],
  files = [] as Array<[string, number]>,
  writes = true,
} = {}) {
  const has = new Map(files);
  const uploads: VersionToStore[] = [];
  /** Whether each of `uploads` asked for the user's review (UP-13). */
  const reviews: boolean[] = [];
  const media: MediaFile[] = [];
  const events: string[] = [];
  const answers = { media: "stored" as Awaited<ReturnType<Store["storeMedia"]>> };
  const unused = async (): Promise<never> => {
    throw new Error("not called by uploads");
  };
  const store: Store = {
    ...NO_AGENTS,
    ...NO_MEDIA,
    recordPreview: async () => true,
    storeVersion: unused,
    isSubscribed: unused,
    recordCheck: unused,
    feedsToCheck: unused,
    recordFetch: unused,
    pendingSubscriptions: unused,
    versionItems: unused,
    acceptVersion: unused,
    accessTokenOwner: async (hash) => (hash === sha(Buffer.from(TOKEN)) ? USER : null),
    recordAgentWrite: async () => writes,
    hostedSources: async () => hosted,
    async deleteUnusedFeedData() {
      events.push("cleanup");
    },
    userMedia: async (_userId, hashes) =>
      new Map([...has].filter(([hash]) => hashes.includes(hash))),
    async storeMedia(_userId, file) {
      if (answers.media === "stored") {
        media.push(file);
        has.set(file.sha256, file.bytes.length);
      }
      return answers.media;
    },
    async storeUpload(version, review) {
      uploads.push(version);
      reviews.push(review);
      events.push("store");
      return {
        feedId: version.feedId ?? FEED,
        result: review
          ? version.feedId
            ? "waits"
            : "waits-to-be-added"
          : version.feedId
            ? "updated"
            : "added",
        changes: { added: version.items.length, changed: 0, removed: 0 },
      };
    },
  };
  return { store, uploads, reviews, media, events, answers };
}
