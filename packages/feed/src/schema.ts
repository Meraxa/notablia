// The JSON Schema of format 1, built from the kind modules (KIND-2, FEED-12).
// docs/architecture/feed-format.md, "The published schema"
import { ifThen } from "./json-schema.ts";
import { type JsonSchema, KINDS } from "./kinds/index.ts";

/** Where the schema is published, and its `$id` (FEED-12). */
export const SCHEMA_URL = "https://docs.notablia.dev/schema/feed-1.json";

const X_FIELDS = { "^x-": true };

function kindSchema(kind: (typeof KINDS)[number]): JsonSchema {
  return {
    description: kind.description,
    type: "object",
    required: ["id", "kind", "policy", ...kind.required, "revision"],
    properties: {
      id: { $ref: "#/$defs/id" },
      kind: { const: kind.kind },
      policy: {
        description: `The item's policy: ${kind.policies.join(" or ")}.`,
        enum: [...kind.policies],
      },
      ...kind.fields,
      url: {
        description: "The page the item comes from, for the Open in source link.",
        $ref: "#/$defs/https",
      },
      revision: { $ref: "#/$defs/revision" },
    },
    patternProperties: X_FIELDS,
    additionalProperties: false,
  };
}

/** The schema, as `docs/schema/feed-1.json` holds it (FEED-13). */
export function feedSchema(): JsonSchema {
  return {
    $schema: "https://json-schema.org/draft/2020-12/schema",
    $id: SCHEMA_URL,
    title: "notablia feed, format 1",
    description:
      "A learn.json file: every learning item of one source. See https://docs.notablia.dev/architecture/feed-format/.",
    type: "object",
    required: ["format", "source", "items"],
    properties: {
      format: { description: "The format's major version.", const: 1 },
      source: { $ref: "#/$defs/source" },
      items: {
        description: "The items, in the order new items are learned.",
        type: "array",
        maxItems: 10000,
        items: { $ref: "#/$defs/item" },
      },
    },
    patternProperties: X_FIELDS,
    additionalProperties: false,
    $defs: {
      https: {
        description: "An https address (FEED-7).",
        type: "string",
        maxLength: 2000,
        pattern: "^https://\\S+$",
      },
      media: {
        description:
          "A file that needs no description: a sound, or the picture of a word (MEDIA-1). See https://docs.notablia.dev/architecture/media/.",
        type: "object",
        required: ["src", "sha256"],
        properties: {
          src: { $ref: "#/$defs/mediaSource" },
          sha256: { $ref: "#/$defs/sha256" },
        },
        patternProperties: X_FIELDS,
        additionalProperties: false,
      },
      image: {
        description:
          "A picture (MEDIA-1): AVIF, WebP, PNG or JPEG, at most 2 MB. See https://docs.notablia.dev/architecture/media/.",
        type: "object",
        required: ["src", "sha256", "alt"],
        properties: {
          src: { $ref: "#/$defs/mediaSource" },
          sha256: { $ref: "#/$defs/sha256" },
          alt: {
            description:
              "What the picture shows, for people who can't see it. It also stands in the picture's place until that is on the device. Plain text.",
            type: "string",
            minLength: 1,
            maxLength: 1000,
          },
        },
        patternProperties: X_FIELDS,
        additionalProperties: false,
      },
      commandLine: {
        description: "A command on one line. Plain text.",
        type: "string",
        minLength: 1,
        maxLength: 500,
        pattern: "^[^\\r\\n]*\\S[^\\r\\n]*$",
      },
      mediaSource: {
        description:
          "Where the file is: an https address, or a path relative to the feed's address or its repository (MEDIA-2).",
        type: "string",
        maxLength: 2000,
        pattern: "^(?:https://|(?![A-Za-z][A-Za-z0-9+.-]*:))\\S+$",
      },
      sha256: {
        description: "The SHA-256 of the file's bytes, as 64 lowercase hex digits.",
        type: "string",
        pattern: "^[0-9a-f]{64}$",
      },
      source: {
        description: "The source the feed belongs to.",
        type: "object",
        required: ["title", "language"],
        properties: {
          title: {
            description: "The source's name, shown in the app.",
            type: "string",
            minLength: 1,
            maxLength: 100,
          },
          author: {
            description: "Who writes the source.",
            type: "string",
            minLength: 1,
            maxLength: 100,
          },
          homepage: {
            description: "Where people can read the source.",
            $ref: "#/$defs/https",
          },
          language: { $ref: "#/$defs/language" },
          description: {
            description:
              "What the source is about, in one sentence, shown in the preview, on the source screen and in the catalog of common feeds. Plain text.",
            type: "string",
            minLength: 1,
            maxLength: 200,
          },
          license: {
            description: "The license of the source's content.",
            $ref: "#/$defs/license",
          },
          credits: {
            description: "The works the source is based on (FEED-15).",
            type: "array",
            maxItems: 20,
            items: { $ref: "#/$defs/credit" },
          },
        },
        patternProperties: X_FIELDS,
        additionalProperties: false,
      },
      license: {
        description:
          "An identifier from the SPDX License List, written as the list writes it, such as CC-BY-4.0 or CC-BY-SA-4.0 (FEED-14). See https://spdx.org/licenses/.",
        type: "string",
        pattern: "^[A-Za-z0-9.+-]{1,64}$",
      },
      credit: {
        description: "A work the source is based on (FEED-15).",
        type: "object",
        required: ["title"],
        properties: {
          title: {
            description: "The work's title. Plain text.",
            type: "string",
            minLength: 1,
            maxLength: 200,
          },
          author: {
            description: "Who made the work. Plain text.",
            type: "string",
            minLength: 1,
            maxLength: 200,
          },
          url: { description: "Where the work is published.", $ref: "#/$defs/https" },
          license: { description: "The work's license.", $ref: "#/$defs/license" },
        },
        patternProperties: X_FIELDS,
        additionalProperties: false,
      },
      language: {
        description: "The language of the items, a BCP 47 tag such as en or de-CH.",
        type: "string",
        pattern: "^[A-Za-z]{2,3}(-[A-Za-z0-9]{2,8})*$",
      },
      id: {
        description:
          "The item's stable ID, unique within the feed: 1 to 128 characters from a-z, 0-9, -, _, . and /, starting with a letter or digit (FEED-2).",
        type: "string",
        pattern: "^[a-z0-9][a-z0-9._/-]{0,127}$",
      },
      revision: {
        description:
          "The item's revision: sha256: and 64 lowercase hex digits, the hash of its normalized content (FEED-6). A file the user adds in the notablia app may leave it out of the items notablia learns: notablia fills it in (HOST-3).",
        type: "string",
        pattern: "^sha256:[0-9a-f]{64}$",
      },
      item: {
        description:
          "Any item. An item of a kind or policy notablia doesn't learn yet needs only these fields (FEED-5).",
        type: "object",
        required: ["id", "kind", "policy", "revision"],
        properties: {
          id: { $ref: "#/$defs/id" },
          kind: {
            description: `What the item is: ${KINDS.map((k) => k.kind).join(", ")}.`,
            type: "string",
            minLength: 1,
          },
          policy: {
            description: "When and why the item comes back, one its kind allows.",
            type: "string",
            minLength: 1,
          },
          revision: { $ref: "#/$defs/revision" },
        },
        allOf: KINDS.map((kind) =>
          ifThen(
            {
              type: "object",
              required: ["kind", "policy"],
              properties: { kind: { const: kind.kind }, policy: { enum: [...kind.policies] } },
            },
            { $ref: `#/$defs/${kind.kind}` },
          ),
        ),
      },
      ...Object.fromEntries(KINDS.map((kind) => [kind.kind, kindSchema(kind)])),
    },
  };
}
