import { readFile } from "node:fs/promises";
import { describe, expect, it } from "vitest";
import {
  checkFeed,
  feedSchema,
  isLearnable,
  KINDS,
  kindOf,
  revision,
  SCHEMA_URL,
} from "../src/index.ts";

const PUBLISHED = new URL("../../../docs/schema/feed-1.json", import.meta.url);

type Defs = Record<string, { properties: Record<string, unknown>; required: string[] }>;

describe("FEED-12, FEED-13: the published schema", () => {
  it("is the file in docs/schema, as the package generates it", async () => {
    // pnpm --filter @notablia/feed schema writes it again. Whitespace is
    // Biome's; keys, their order and every value must match.
    const published: unknown = JSON.parse(await readFile(PUBLISHED, "utf8"));
    expect(JSON.stringify(published)).toBe(JSON.stringify(feedSchema()));
  });

  it("is published at its $id", () => {
    expect(feedSchema().$id).toBe(SCHEMA_URL);
    expect(SCHEMA_URL).toBe("https://docs.notablia.dev/schema/feed-1.json");
  });

  it("describes every field of every kind", () => {
    const defs = feedSchema().$defs as Defs;
    for (const kind of KINDS) {
      for (const [name, field] of Object.entries(kind.fields)) {
        expect(field.description, `${kind.kind}.${name}`).toBeTruthy();
      }
    }
    for (const [name, def] of Object.entries(defs)) {
      expect((def as { description?: string }).description, name).toBeTruthy();
    }
  });
});

describe("KIND-1, KIND-2: kinds are defined once", () => {
  it("builds each kind's schema from its module, with the shared fields around it", () => {
    const defs = feedSchema().$defs as Defs;
    for (const kind of KINDS) {
      const def = defs[kind.kind];
      if (!def) throw new Error(`no schema for ${kind.kind}`);
      const own = Object.keys(def.properties).filter(
        (field) => !["id", "kind", "policy", "url", "revision"].includes(field),
      );
      expect(own).toEqual(Object.keys(kind.fields));
      expect(def.required).toEqual(["id", "kind", "policy", ...kind.required, "revision"]);
    }
  });

  it("never names a content field like a shared field", () => {
    for (const kind of KINDS) {
      for (const shared of ["id", "kind", "policy", "url", "revision"]) {
        expect(Object.keys(kind.fields)).not.toContain(shared);
      }
    }
  });

  it("learns an item only with a policy its kind allows", () => {
    expect(isLearnable({ kind: "concept", policy: "memorize" })).toBe(true);
    expect(isLearnable({ kind: "quote", policy: "resurface" })).toBe(true);
    expect(isLearnable({ kind: "concept", policy: "reference" })).toBe(true);
    expect(isLearnable({ kind: "quote", policy: "reference" })).toBe(false);
    expect(isLearnable({ kind: "concept", policy: "resurface" })).toBe(false);
    expect(isLearnable({ kind: "quote", policy: "memorize" })).toBe(false);
    expect(isLearnable({ kind: "vocab", policy: "memorize" })).toBe(true);
    expect(isLearnable({ kind: "vocab", policy: "reference" })).toBe(false);
    expect(isLearnable({ kind: "later", policy: "memorize" })).toBe(false);
  });

  it("names each kind's skills", () => {
    expect(kindOf("concept")?.skills).toEqual(["recall"]);
    expect(kindOf("command")?.skills).toEqual(["recall"]);
    expect(kindOf("list")?.skills).toEqual(["recall"]);
    expect(kindOf("comparison")?.skills).toEqual(["recall"]);
    expect(kindOf("diagram")?.skills).toEqual(["recall"]);
    expect(kindOf("quote")?.skills).toEqual(["resurface"]);
    expect(kindOf("vocab")?.skills).toEqual(["understand", "produce"]);
  });
});

async function feedWith(items: unknown[]) {
  return {
    format: 1,
    source: { title: "Book notes", language: "en" },
    items,
  };
}

async function quote(overrides: Record<string, unknown> = {}) {
  const item: Record<string, unknown> = {
    id: "principles/overlook",
    kind: "quote",
    policy: "resurface",
    text: "As the art of reading (after a certain stage in one's education) is the art of skipping, so the art of being wise is the art of knowing what to overlook.",
    work: { type: "book", title: "The Principles of Psychology", author: "William James" },
    note: "Deciding what *not* to keep is half of note-taking.",
    ...overrides,
  };
  item.revision = await revision(item as { kind: string });
  return item;
}

describe("Quotes in a feed", () => {
  it("learns a quote with its work and note", async () => {
    const result = await checkFeed(await feedWith([await quote()]));
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.learnable.map((item) => item.kind)).toEqual(["quote"]);
    expect(result.skipped).toBe(0);
  });

  it("learns a quote without an author or a note", async () => {
    const minimal = await quote({
      work: { type: "podcast", title: "Episode 12" },
      note: undefined,
    });
    delete minimal.note;
    minimal.revision = await revision(minimal as { kind: string });
    expect((await checkFeed(await feedWith([minimal]))).ok).toBe(true);
  });

  it("names the field a quote is missing or gets wrong", async () => {
    const message = async (item: Record<string, unknown>) => {
      const result = await checkFeed(await feedWith([item]));
      if (result.ok || result.problem.kind !== "invalid") throw new Error("expected invalid");
      return result.problem.message;
    };
    // The schema is checked before any revision, so these need none of the right value.
    const bad = (overrides: Record<string, unknown>) => ({
      id: "q",
      kind: "quote",
      policy: "resurface",
      text: "Text",
      work: { type: "book", title: "Title" },
      revision: `sha256:${"0".repeat(64)}`,
      ...overrides,
    });
    expect(await message(bad({ text: undefined }))).toBe("items[0].text is missing.");
    expect(await message(bad({ work: { title: "T" } }))).toBe("items[0].work.type is missing.");
    expect(await message(bad({ work: { type: "film", title: "T" } }))).toBe(
      "items[0].work.type must be one of book, podcast.",
    );
    expect(await message(bad({ work: { type: "book", title: "T", isbn: "1" } }))).toBe(
      "items[0].work.isbn isn't allowed.",
    );
  });

  it("refuses a quote whose revision doesn't match its content", async () => {
    const item = { ...(await quote()), text: "Changed after hashing." };
    const result = await checkFeed(await feedWith([item]));
    expect(result.ok).toBe(false);
  });
});

describe("KIND-6: a new kind is an addition to format 1", () => {
  it("leaves a feed of concepts exactly as valid, with the same revisions", async () => {
    const { createHash } = await import("node:crypto");
    // The revision M3 computed for this concept.
    const before = `sha256:${createHash("sha256").update('["concept","Term","Body"]').digest("hex")}`;
    expect(await revision({ kind: "concept", term: "Term", body: "Body" })).toBe(before);
    const result = await checkFeed(
      await feedWith([
        {
          id: "a",
          kind: "concept",
          policy: "memorize",
          term: "Term",
          body: "Body",
          revision: before,
        },
      ]),
    );
    expect(result.ok).toBe(true);
  });
});
