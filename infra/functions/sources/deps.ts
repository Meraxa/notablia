// What the source function's adapters share: the Lambda and the local server
// differ only in how requests arrive and which credentials sign the writes.
// docs/architecture/sources.md, "The source function"
import { createClient } from "@aws-amplifygen3/backend-client-js";
import {
  type DataApiClient,
  dataApiStore,
  type FetchPolicy,
  fetchFeed,
  type HandlerDeps,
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
          selectWhere: (table, columns, equal) => client.from(table).select(columns).match(equal),
        };
        store = dataApiStore(api);
        stores.set(backend, store);
      }
      return store;
    },
    fetchFeed: (url) => fetchFeed(url, { policy }),
    policy,
    isAllowedOrigin: originMatcher(origins),
  };
}
