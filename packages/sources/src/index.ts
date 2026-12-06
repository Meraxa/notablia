// @notablia/sources: adding a source by URL (docs/architecture/sources.md).
export { isPublicAddress } from "./address.ts";
export { type DataApiClient, dataApiStore } from "./data-api.ts";
export {
  FEED_PORT,
  type FetchOptions,
  type FetchResult,
  fetchFeed,
  MAX_BYTES,
  MAX_REDIRECTS,
  type Resolve,
  TIMEOUT_MS,
} from "./fetch-feed.ts";
export { type HandlerDeps, handleRequest } from "./handler.ts";
export {
  PREVIEWS_PER_HOUR,
  type Preview,
  type PreviewDeps,
  type PreviewError,
  type PreviewResult,
  previewSource,
  type Store,
  type StoredItem,
  type VersionToStore,
} from "./preview.ts";
export { type Caller, originMatcher, type TokenVerifier, tokenVerifier } from "./token.ts";
export {
  type FetchPolicy,
  isLocalHost,
  MAX_URL_LENGTH,
  normalizeFeedUrl,
  parseFeedUrl,
  STRICT,
} from "./url.ts";
