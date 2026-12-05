// Checks the sample feed (docs/architecture/feed-format.md, "The sample feed").
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { checkFeed } from "@notablia/feed";
import { describe, expect, it } from "vitest";

const SOURCE = fileURLToPath(new URL("../../../docs/sample/learn.json", import.meta.url));
const DIST = fileURLToPath(new URL("../dist/", import.meta.url));
const SITE = "https://docs.notablia.dev/";

const json: unknown = JSON.parse(readFileSync(SOURCE, "utf8"));

describe("The sample feed", () => {
  it("passes the feed checks, revisions included", async () => {
    const result = await checkFeed(json);
    expect(result.ok ? "ok" : result.problem).toBe("ok");
    if (!result.ok) return;
    expect(result.skipped).toBe(0);
    expect(result.learnable.length).toBeGreaterThanOrEqual(10);
  });

  it("DOCS-7: is published unchanged at /sample/learn.json", () => {
    expect(readFileSync(path.join(DIST, "sample/learn.json"), "utf8")).toBe(
      readFileSync(SOURCE, "utf8"),
    );
  });

  it("links each item to a page of the docs site", async () => {
    const result = await checkFeed(json);
    if (!result.ok) throw new Error("the sample feed is invalid");
    for (const item of result.learnable) {
      expect(item.url, item.id).toMatch(new RegExp(`^${SITE}`));
      const page = (item.url ?? "").slice(SITE.length).replace(/#.*$/, "");
      expect(existsSync(path.join(DIST, page, "index.html")), `${item.id}: ${item.url}`).toBe(true);
    }
  });
});
