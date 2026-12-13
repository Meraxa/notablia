// @notablia/feed: the learn.json format (docs/architecture/feed-format.md).
export {
  checkFeed,
  describeError,
  type Feed,
  type FeedCheck,
  type FeedCredit,
  type FeedItem,
  type FeedProblem,
  type FeedSource,
  FORMAT,
  MAX_ITEMS,
  type OtherItem,
} from "./check.ts";
export {
  BIG_CHANGE_BELOW,
  type ChangedItem,
  type Comparison,
  compareVersions,
  type FieldChange,
  isBigChange,
  isSilent,
  testedWords,
  type VersionItem,
  wordSimilarity,
} from "./compare.ts";
export {
  type ConceptContent,
  type ConceptItem,
  isLearnable,
  type JsonSchema,
  KINDS,
  type Kind,
  kindOf,
  type LearnableItem,
  type QuoteContent,
  type QuoteItem,
  type QuoteWork,
  READER,
} from "./kinds/index.ts";
export { isLicense, licenseUrl } from "./licenses.ts";
export { normalizeBody, normalizeTerm } from "./normalize.ts";
export { contentHash, type RevisionInput, revision, type VersionContent } from "./revision.ts";
export { feedSchema, SCHEMA_URL } from "./schema.ts";
