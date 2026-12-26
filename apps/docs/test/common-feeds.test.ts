// Checks the common feeds (docs/architecture/common-feeds.md, CF-1 and CF-2)
// and the sample feed among them (feed-format.md, "The sample feed").
import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { checkFeed } from "@notablia/feed";
import { describe, expect, it } from "vitest";

const FEEDS = fileURLToPath(new URL("../../../docs/feeds/", import.meta.url));
const DIST = fileURLToPath(new URL("../dist/", import.meta.url));
const SITE = "https://docs.notablia.dev/";
const SAMPLE = "how-notablia-works";

const slugs = readdirSync(FEEDS, { withFileTypes: true })
  .filter((entry) => entry.isDirectory())
  .map((entry) => entry.name);

const read = (slug: string): unknown =>
  JSON.parse(readFileSync(path.join(FEEDS, slug, "learn.json"), "utf8"));

describe("The common feeds", () => {
  it("include the sample feed", () => {
    expect(slugs).toContain(SAMPLE);
  });

  describe.each(slugs)("%s", (slug) => {
    it("CF-1: has a slug of a-z, 0-9 and -, starting with a letter, and a learn.json", () => {
      expect(slug).toMatch(/^[a-z][a-z0-9-]{0,63}$/);
      expect(existsSync(path.join(FEEDS, slug, "learn.json"))).toBe(true);
    });

    it("CF-2: passes the feed checks, revisions included, and every item can be learned", async () => {
      const result = await checkFeed(read(slug));
      expect(result.ok ? "ok" : result.problem).toBe("ok");
      if (!result.ok) return;
      expect(result.skipped).toBe(0);
    });

    it("CF-2: is written by notablia, with a description and a license", async () => {
      const result = await checkFeed(read(slug));
      if (!result.ok) throw new Error(`${slug} is invalid`);
      const { source } = result.feed;
      expect(source.author).toBe("notablia");
      expect(source.description).toBeTruthy();
      expect(source.license).toBeTruthy();
    });

    it("DOCS-7: is published unchanged at /feeds/<slug>/learn.json", () => {
      const file = `feeds/${slug}/learn.json`;
      expect(readFileSync(path.join(DIST, file), "utf8")).toBe(
        readFileSync(path.join(FEEDS, slug, "learn.json"), "utf8"),
      );
    });
  });
});

describe("The sample feed", () => {
  it("teaches with at least ten items", async () => {
    const result = await checkFeed(read(SAMPLE));
    if (!result.ok) throw new Error("the sample feed is invalid");
    expect(result.learnable.length).toBeGreaterThanOrEqual(10);
  });

  it("links each item to a page of the docs site", async () => {
    const result = await checkFeed(read(SAMPLE));
    if (!result.ok) throw new Error("the sample feed is invalid");
    for (const item of result.learnable) {
      expect(item.url, item.id).toMatch(new RegExp(`^${SITE}`));
      const page = (item.url ?? "").slice(SITE.length).replace(/#.*$/, "");
      expect(existsSync(path.join(DIST, page, "index.html")), `${item.id}: ${item.url}`).toBe(true);
    }
  });
});
