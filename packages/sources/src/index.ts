// @notablia/sources: adding a source by URL or from a file, checking sources
// for updates, and the MCP server for coding agents
// (docs/architecture/sources.md, hosted-sources.md, content-updates.md,
// mcp-server.md).
export { isPublicAddress } from "./address.ts";
export {
  AGENT_WRITES_PER_HOUR,
  type AgentContext,
  type AgentResult,
  applyChange,
  createSource,
  discardSource,
  getSource,
  listSources,
  MAX_ANSWER_BYTES,
  MESSAGES,
  type SourceChange,
  updateSource,
  WRITE_ATTEMPTS,
} from "./agent.ts";
export {
  CHECK_BATCH,
  CHECK_EVERY_SECONDS,
  CHECK_FETCH_BUDGET_MS,
  type CheckDeps,
  type CheckSummary,
  checkSources,
  describeFailure,
} from "./check.ts";
export {
  type DataApiClient,
  dataApiStore,
  HASHES_PER_REQUEST,
  MAX_REQUEST_BYTES,
  PAGE_SIZE,
  type SelectOptions,
} from "./data-api.ts";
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
  accessTokenHash,
  INSTRUCTIONS,
  type McpDeps,
  mcpServer,
  serveMcp,
  TOKEN_MESSAGE,
} from "./mcp.ts";
export {
  checkMedia,
  imageType,
  MAX_FILE_BYTES,
  MAX_IMAGE_BYTES,
  MAX_MEDIA_BYTES,
  type MediaFile,
  type MediaFiles,
  soundType,
} from "./media.ts";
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
export {
  MAX_MEDIA_ANSWER_BYTES,
  MAX_MEDIA_REQUEST,
  type MediaHeader,
  serveMedia,
} from "./serve-media.ts";
export type {
  FeedToCheck,
  HostedSource,
  PendingSubscription,
  Store,
  StoredItem,
  StoredUpload,
  UpdateCounts,
  VersionToStore,
} from "./store.ts";
export {
  branchBackend,
  type Caller,
  originMatcher,
  type TokenVerifier,
  tokenVerifier,
} from "./token.ts";
export { serveUpload, UPLOAD_MESSAGES, type UploadDeps } from "./upload.ts";
export {
  type FetchPolicy,
  isLocalHost,
  MAX_URL_LENGTH,
  normalizeFeedUrl,
  parseFeedUrl,
  STRICT,
} from "./url.ts";
export { skillBody, writingGuide } from "./writing-guide.ts";
