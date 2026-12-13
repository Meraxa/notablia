// Checks a feed against format 1 (FEED-1 to FEED-7).
// docs/architecture/feed-format.md
import { Ajv2020, type ErrorObject } from "ajv/dist/2020.js";
import { isLearnable, type LearnableItem } from "./kinds/index.ts";
import { isLicense } from "./licenses.ts";
import { contentHash, revision } from "./revision.ts";
import { feedSchema } from "./schema.ts";

/** The highest feed format this package understands (FEED-4). */
export const FORMAT = 1;

/** The most items a feed may hold (FEED-3). */
export const MAX_ITEMS = 10_000;

/** A work a source is based on (FEED-15). */
export interface FeedCredit {
  title: string;
  author?: string;
  url?: string;
  /** An SPDX license identifier (FEED-14). */
  license?: string;
}

export interface FeedSource {
  title: string;
  author?: string;
  homepage?: string;
  language: string;
  description?: string;
  /** An SPDX license identifier (FEED-14). */
  license?: string;
  credits?: FeedCredit[];
}

/** An item of a kind or policy notablia doesn't know yet (FEED-5). */
export interface OtherItem {
  id: string;
  kind: string;
  policy: string;
  revision: string;
  [field: string]: unknown;
}

export type FeedItem = LearnableItem | OtherItem;

export interface Feed {
  format: 1;
  source: FeedSource;
  items: FeedItem[];
}

export type FeedCheck =
  | {
      ok: true;
      feed: Feed;
      /** The items notablia learns, in feed order. */
      learnable: LearnableItem[];
      /** How many items are left out of learning (FEED-5). */
      skipped: number;
      /** Identifies the version ("Versions and the content hash"). */
      contentHash: string;
    }
  | { ok: false; problem: FeedProblem };

export type FeedProblem =
  /** Not a JSON object with `format` (SRC-14). */
  | { kind: "not-a-feed" }
  /** A higher `format` than this package knows (FEED-4, SRC-16). */
  | { kind: "newer-format"; format: number }
  /** More items than a feed may hold (FEED-3, SRC-17). */
  | { kind: "too-big" }
  /** Fails the checks; `message` names the first error, such as "items[3].term is missing." (SRC-15). */
  | { kind: "invalid"; message: string };

const ajv = new Ajv2020({ allErrors: false, strict: true });
const validate = ajv.compile<Feed>(feedSchema());

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** `/items/3/term` becomes `items[3].term`. */
function fieldName(pointer: string): string {
  return pointer
    .split("/")
    .slice(1)
    .map((part) => part.replace(/~1/g, "/").replace(/~0/g, "~"))
    .reduce(
      (name, part) => (/^\d+$/.test(part) ? `${name}[${part}]` : name ? `${name}.${part}` : part),
      "",
    );
}

const PATTERN_MESSAGES: Record<string, string> = {
  https: "must be an address that starts with https://",
  language: "isn't a language tag such as en or de",
  license: "isn't an SPDX license identifier, such as CC-BY-4.0",
  id: "isn't a valid item ID: 1 to 128 characters from a-z, 0-9, -, _, . and /, starting with a letter or digit",
  revision: "isn't a revision: sha256: followed by 64 lowercase hex digits",
};

const TYPE_NAMES: Record<string, string> = {
  string: "a string",
  number: "a number",
  integer: "a whole number",
  object: "an object",
  array: "a list",
  boolean: "true or false",
};

/** A sentence for the first schema error, naming the field. */
export function describeError(error: ErrorObject): string {
  const field = fieldName(error.instancePath);
  const subject = field || "The feed";
  const params = error.params as Record<string, unknown>;
  switch (error.keyword) {
    case "required": {
      const missing = String(params.missingProperty);
      return `${field ? `${field}.${missing}` : missing} is missing.`;
    }
    case "additionalProperties": {
      const extra = String(params.additionalProperty);
      return `${field ? `${field}.${extra}` : extra} isn't allowed.`;
    }
    case "type":
      return `${subject} should be ${TYPE_NAMES[String(params.type)] ?? String(params.type)}.`;
    case "minLength":
      return `${subject} is empty.`;
    case "maxLength":
      return `${subject} is longer than ${String(params.limit)} characters.`;
    case "maxItems": {
      const limit = Number(params.limit).toLocaleString("en");
      return field === "items"
        ? `The feed has more than ${limit} items.`
        : `${subject} has more than ${limit} entries.`;
    }
    case "const":
      return `${subject} must be ${JSON.stringify(params.allowedValue)}.`;
    case "enum":
      return `${subject} must be one of ${(params.allowedValues as unknown[]).map(String).join(", ")}.`;
    case "pattern": {
      const def = /#\/\$defs\/(\w+)\/pattern$/.exec(error.schemaPath)?.[1] ?? "";
      return `${subject} ${PATTERN_MESSAGES[def] ?? "isn't valid"}.`;
    }
    default:
      return `${subject} ${error.message ?? "isn't valid"}.`;
  }
}

/** Checks a parsed feed. Every rule but the 5 MB size (checked while fetching) is checked here. */
export async function checkFeed(json: unknown): Promise<FeedCheck> {
  if (!isObject(json) || !("format" in json)) return { ok: false, problem: { kind: "not-a-feed" } };
  const { format } = json;
  if (typeof format === "number" && Number.isInteger(format) && format > FORMAT) {
    return { ok: false, problem: { kind: "newer-format", format } };
  }
  if (Array.isArray(json.items) && json.items.length > MAX_ITEMS) {
    return { ok: false, problem: { kind: "too-big" } };
  }
  if (!validate(json)) {
    // The `if` of an item only selects its kind's schema; the error is the one below it.
    const error = validate.errors?.find((e) => e.keyword !== "if");
    const message = error ? describeError(error) : "The feed isn't valid.";
    return { ok: false, problem: { kind: "invalid", message } };
  }
  const feed = json;

  // FEED-14: the schema checks the form of a license; the SPDX list decides whether it exists.
  const licenses: [string, string | undefined][] = [
    ["source.license", feed.source.license],
    ...(feed.source.credits ?? []).map((credit, index): [string, string | undefined] => [
      `source.credits[${index}].license`,
      credit.license,
    ]),
  ];
  for (const [field, license] of licenses) {
    if (license !== undefined && !isLicense(license)) {
      const message = `${field} isn't an SPDX license identifier, such as CC-BY-4.0.`;
      return { ok: false, problem: { kind: "invalid", message } };
    }
  }

  const seen = new Map<string, number>();
  for (const [index, item] of feed.items.entries()) {
    const first = seen.get(item.id);
    if (first !== undefined) {
      const message = `items[${index}].id repeats items[${first}].id, "${item.id}".`;
      return { ok: false, problem: { kind: "invalid", message } };
    }
    seen.set(item.id, index);
  }

  const learnable: LearnableItem[] = [];
  for (const [index, item] of feed.items.entries()) {
    if (!isLearnable(item)) continue;
    if ((await revision(item)) !== item.revision) {
      const message = `items[${index}].revision doesn't match the item's content.`;
      return { ok: false, problem: { kind: "invalid", message } };
    }
    learnable.push(item as LearnableItem);
  }

  return {
    ok: true,
    feed,
    learnable,
    skipped: feed.items.length - learnable.length,
    contentHash: await contentHash(feed),
  };
}
