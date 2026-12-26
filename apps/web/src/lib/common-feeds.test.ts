// @vitest-environment node
// The catalog's build (docs/architecture/common-feeds.md, CF-1 to CF-3).
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { revision } from "@notablia/feed";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { FEEDS_DIR, readCommonFeeds } from "../../common-feeds";

let dir: string;

beforeEach(async () => {
  dir = await mkdtemp(path.join(tmpdir(), "common-feeds-"));
});

afterEach(async () => {
  await rm(dir, { recursive: true, force: true });
});

async function concept(id: string) {
  const item = { kind: "concept", id, policy: "memorize", term: id, body: `About ${id}.` };
  return { ...item, revision: await revision(item) };
}

async function feed(slug: string, source: Record<string, unknown> = {}, items?: unknown[]) {
  await mkdir(path.join(dir, slug));
  const json = {
    format: 1,
    source: {
      title: slug,
      author: "notablia",
      language: "en",
      description: `All about ${slug}.`,
      license: "CC-BY-4.0",
      ...source,
    },
    items: items ?? [await concept("a"), await concept("b")],
  };
  await writeFile(path.join(dir, slug, "learn.json"), JSON.stringify(json));
}

describe("CF-3: the catalog", () => {
  it("lists each feed's address, title, description and number of items, ordered by title", async () => {
    await feed("zebra", { title: "Zebra crossings" });
    await feed("web-security", { title: "Web security basics" });
    await feed("apples", { title: "apples and pears" });
    const catalog = await readCommonFeeds(dir, "https://docs.example/feeds/");
    expect(catalog.map((entry) => entry.title)).toEqual([
      "apples and pears",
      "Web security basics",
      "Zebra crossings",
    ]);
    expect(catalog[1]).toEqual({
      url: "https://docs.example/feeds/web-security/learn.json",
      title: "Web security basics",
      description: "All about web-security.",
      itemCount: 2,
    });
  });

  it("CF-1: fails on a slug that isn't a-z, 0-9 and -, starting with a letter", async () => {
    await feed("Web_Security");
    await expect(readCommonFeeds(dir)).rejects.toThrow("docs/feeds/Web_Security: a slug is");
  });

  it("CF-2: fails on a feed that doesn't pass the checks, naming the first error", async () => {
    const broken = { ...(await concept("a")), revision: `sha256:${"0".repeat(64)}` };
    await feed("broken", {}, [broken]);
    await expect(readCommonFeeds(dir)).rejects.toThrow(
      "docs/feeds/broken: items[0].revision doesn't match the item's content.",
    );
  });

  it("CF-2: fails on a feed without notablia as its author, a description or a license", async () => {
    await feed("someone", { author: "Someone" });
    await expect(readCommonFeeds(dir)).rejects.toThrow('source.author must be "notablia"');
    await rm(path.join(dir, "someone"), { recursive: true });

    await feed("undescribed", { description: undefined });
    await expect(readCommonFeeds(dir)).rejects.toThrow("source.description is missing");
    await rm(path.join(dir, "undescribed"), { recursive: true });

    await feed("unlicensed", { license: undefined });
    await expect(readCommonFeeds(dir)).rejects.toThrow("source.license is missing");
  });

  it("fails on a folder without a readable learn.json", async () => {
    await mkdir(path.join(dir, "empty"));
    await expect(readCommonFeeds(dir)).rejects.toThrow(
      "docs/feeds/empty: learn.json can't be read",
    );
  });

  it("reads the real common feeds, the sample among them", async () => {
    const catalog = await readCommonFeeds(FEEDS_DIR);
    expect(catalog.map((entry) => entry.url)).toContain(
      "https://docs.notablia.dev/feeds/how-notablia-works/learn.json",
    );
  });
});
