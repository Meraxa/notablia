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
export { askedLabels, type FlowRows, flowRows, withNormalizedLabels } from "./diagram.ts";
export { exportFeed, exportFileName, type StoredVersion } from "./export.ts";
export { fillRevisions } from "./file.ts";
export {
  type Arrow,
  type CommandContent,
  type CommandItem,
  type ComparisonContent,
  type ComparisonItem,
  type ConceptContent,
  type ConceptItem,
  type DiagramContent,
  type DiagramItem,
  isLearnable,
  isPracticeStep,
  isTextStep,
  type JsonSchema,
  KINDS,
  type Kind,
  kindOf,
  type LearnableItem,
  type LessonContent,
  type LessonItem,
  type LessonStep,
  type ListContent,
  type ListEntry,
  type ListItem,
  type OtherStep,
  type PracticeStep,
  type QuoteContent,
  type QuoteItem,
  type QuoteWork,
  READER,
  STEP_TYPES,
  type Statement,
  type TextStep,
  type VocabContent,
  type VocabItem,
} from "./kinds/index.ts";
export { isLicense, licenseUrl } from "./licenses.ts";
export type { ImageObject, MediaObject, UsedFile } from "./media.ts";
export { normalizeBody, normalizeTerm } from "./normalize.ts";
export { contentHash, type RevisionInput, revision, type VersionContent } from "./revision.ts";
export { feedSchema, SCHEMA_URL } from "./schema.ts";
