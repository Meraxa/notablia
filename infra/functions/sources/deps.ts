// What the source function's adapters share: the Lambda and the local server
// differ only in how requests arrive and which credentials sign the writes.
// docs/architecture/sources.md, "The source function"
import { createClient } from "@aws-amplifygen3/backend-client-js";
import {
  branchBackend,
  type DataApiClient,
  dataApiStore,
  type FetchPolicy,
  fetchFeed,
  type HandlerDeps,
  type MediaFiles,
  originMatcher,
  type Store,
  tokenVerifier,
} from "@notablia/sources";

export interface AwsCredentials {
  accessKeyId: string;
  secretAccessKey: string;
  sessionToken?: string;
}

export interface SourcesConfig {
  /** Backend URL patterns whose users may call the function (SRC-1). */
  backends: readonly string[];
  /** App origin patterns the function answers from a browser (CORS). */
  origins: readonly string[];
  /** Signs the Data API requests, which makes them service_role. */
  credentials: () => Promise<AwsCredentials>;
  policy: FetchPolicy;
  /** Where the media files of a backend are (media.md, "Storage"). */
  mediaFor: (backend: string) => MediaFiles;
  /** The backend of the MCP server's `/mcp`; `/mcp/<branch>` fills a backend pattern in (MCP-9). */
  mcpBackend: string;
  /** The text of .agents/skills/notablia-feed/SKILL.md, which get_writing_guide hands out (HOST-16). */
  skill: string;
}

/** A comma-separated environment variable as a list. */
export function list(value: string | undefined): string[] {
  return (value ?? "")
    .split(",")
    .map((entry) => entry.trim())
    .filter(Boolean);
}

export function sourcesDeps({
  backends,
  origins,
  credentials,
  policy,
  mediaFor,
  mcpBackend,
  skill,
}: SourcesConfig): HandlerDeps {
  if (backends.length === 0) throw new Error("SOURCES_BACKENDS names no backend");
  const stores = new Map<string, Store>();
  return {
    verifier: tokenVerifier(originMatcher(backends)),
    storeFor(backend) {
      let store = stores.get(backend);
      if (!store) {
        const client = createClient(backend, { awsCredentialsProvider: credentials });
        const api: DataApiClient = {
          rpc: (fn, args) => client.rpc(fn, args),
          selectWhere: (table, columns, equal, options) => {
            let query = client.from(table).select(columns).match(equal);
            if (options?.order) query = query.order(options.order);
            if (options?.range) query = query.range(...options.range);
            return query;
          },
          updateWhere: (table, values, equal) =>
            client.from(table).update(values).match(equal).select(),
        };
        store = dataApiStore(api, mediaFor(backend));
        stores.set(backend, store);
      }
      return store;
    },
    fetchFeed: (url, validators) =>
      fetchFeed(url, { policy, ...(validators ? { validators } : {}) }),
    policy,
    isAllowedOrigin: originMatcher(origins),
    mcp: {
      backendFor: (branch) => (branch === null ? mcpBackend : branchBackend(backends, branch)),
      skill,
    },
  };
}
