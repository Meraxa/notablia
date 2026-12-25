// What tests of the source function share: the parts of a store and of the
// handler's deps a test of something else doesn't use.
import type { HandlerDeps, HostedSource, MediaFiles, Store } from "../src/index.ts";

/** The store methods only the MCP server calls (mcp-server.md). */
export const NO_AGENTS: Pick<
  Store,
  | "accessTokenOwner"
  | "recordAgentWrite"
  | "storedVersion"
  | "storeNewerVersion"
  | "discardWaitingSource"
> = {
  accessTokenOwner: async () => null,
  recordAgentWrite: async () => true,
  storedVersion: async () => {
    throw new Error("no version is read");
  },
  storeNewerVersion: async () => null,
  discardWaitingSource: async () => false,
};

/** The store methods only uploads call (uploads.md), for a user without files. */
export const NO_MEDIA: Pick<Store, "userMedia" | "storeMedia" | "readMedia" | "storeUpload"> = {
  userMedia: async () => new Map(),
  storeMedia: async () => {
    throw new Error("no file is stored");
  },
  readMedia: async () => {
    throw new Error("no file is read");
  },
  storeUpload: async () => {
    throw new Error("no upload is stored");
  },
};

/** The files of a backend that has none. */
export const NO_FILES: MediaFiles = {
  put: async () => {
    throw new Error("no file is put");
  },
  get: async () => {
    throw new Error("no file is read");
  },
  delete: async () => {
    throw new Error("no file is deleted");
  },
};

/** The MCP server's deps for tests of other paths: it serves no backend. */
export const NO_MCP: HandlerDeps["mcp"] = { backendFor: () => undefined, skill: "" };

/** A source from a file the user added, with one item to memorize. */
export function hostedSource(overrides: Partial<HostedSource> = {}): HostedSource {
  return {
    subscriptionId: "s1",
    feedId: "f1",
    origin: "file",
    acceptedVersionId: "v1",
    contentHash: "sha256:1",
    newestVersionId: "v1",
    newestContentHash: "sha256:1",
    title: "Hokusai",
    author: "Claude",
    policyCounts: { memorize: 1 },
    skippedCount: 0,
    ...overrides,
  };
}
