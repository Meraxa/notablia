// @notablia/sources: adding a source by URL or from a file, and checking
// sources for updates (docs/architecture/sources.md, hosted-sources.md,
// content-updates.md).
export { isPublicAddress } from "./address.ts";
export {
  CHECK_BATCH,
  CHECK_EVERY_SECONDS,
  CHECK_FETCH_BUDGET_MS,
  type CheckDeps,
  type CheckSummary,
  checkSources,
  describeFailure,
} from "./check.ts";
export { type DataApiClient, dataApiStore, PAGE_SIZE, type SelectOptions } from "./data-api.ts";
export {
  FEED_PORT,
  type FetchOptions,
  type FetchResult,
  fetchFeed,
  MAX_BYTES,
  MAX_REDIRECTS,
  type Resolve,
  TIMEOUT_MS,
  type Validators,
} from "./fetch-feed.ts";
export {
  addFile,
  type FileDeps,
  type FileError,
  type FilePreview,
  type FileResult,
  MAX_HOSTED_SOURCES,
} from "./file.ts";
export { type HandlerDeps, handleRequest } from "./handler.ts";
export {
  describePreview,
  PREVIEWS_PER_HOUR,
  type Preview,
  type PreviewDeps,
  type PreviewError,
  type PreviewResult,
  previewSource,
} from "./preview.ts";
export {
  type ContentError,
  type DescribedVersion,
  describeVersion,
  type FetchFeed,
  type ReadError,
  type ReadResult,
  readFeed,
} from "./read-feed.ts";
export type {
  FeedToCheck,
  HostedSource,
  PendingSubscription,
  Store,
  StoredItem,
  UpdateCounts,
  VersionToStore,
} from "./store.ts";
export { type Caller, originMatcher, type TokenVerifier, tokenVerifier } from "./token.ts";
export {
  type FetchPolicy,
  isLocalHost,
  MAX_URL_LENGTH,
  normalizeFeedUrl,
  parseFeedUrl,
  STRICT,
} from "./url.ts";
