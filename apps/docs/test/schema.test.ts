// Checks the published feed schema (docs/architecture/feed-format.md, "The published schema").
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { feedSchema, SCHEMA_URL } from "@notablia/feed";
import { describe, expect, it } from "vitest";

const SOURCE = fileURLToPath(new URL("../../../docs/schema/feed-1.json", import.meta.url));
const DIST = fileURLToPath(new URL("../dist/", import.meta.url));

describe("The published feed schema", () => {
  it("DOCS-7: is published unchanged at /schema/feed-1.json", () => {
    expect(readFileSync(path.join(DIST, "schema/feed-1.json"), "utf8")).toBe(
      readFileSync(SOURCE, "utf8"),
    );
  });

  it("FEED-12: names its own address as its $id", () => {
    expect(new URL(SCHEMA_URL).pathname).toBe("/schema/feed-1.json");
    expect(feedSchema().$id).toBe(SCHEMA_URL);
  });
});
