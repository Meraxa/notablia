// The catalog of common feeds, built into the app (docs/architecture/common-feeds.md,
// CF-1 to CF-3): the build reads every docs/feeds/<slug>/learn.json, checks it,
// and hands the app only what the catalog shows, as `virtual:common-feeds`.
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { checkFeed } from "@notablia/feed";
import type { Plugin } from "vite";

/** Where the docs site publishes the common feeds (CF-1, DOCS-7). */
export const COMMON_FEEDS_URL = "https://docs.notablia.dev/feeds/";

/** The folder that holds them. */
export const FEEDS_DIR = fileURLToPath(new URL("../../docs/feeds/", import.meta.url));

/** A common feed as the catalog lists it (CF-4). */
export interface CatalogFeed {
  url: string;
  title: string;
  description: string;
  itemCount: number;
}

const SLUG = /^[a-z][a-z0-9-]{0,63}$/;

/**
 * Reads and checks every common feed in `dir` and returns the catalog,
 * ordered by title (CF-3). Throws, naming the feed, when one breaks CF-1 or CF-2.
 */
export async function readCommonFeeds(
  dir: string = FEEDS_DIR,
  base: string = COMMON_FEEDS_URL,
): Promise<CatalogFeed[]> {
  const entries = await readdir(dir, { withFileTypes: true });
  const catalog: CatalogFeed[] = [];
  for (const entry of entries.filter((candidate) => candidate.isDirectory())) {
    const slug = entry.name;
    const fail = (problem: string) => new Error(`docs/feeds/${slug}: ${problem}`);
    if (!SLUG.test(slug)) {
      throw fail(
        "a slug is 1 to 64 characters from a-z, 0-9 and -, starting with a letter (CF-1).",
      );
    }
    let json: unknown;
    try {
      json = JSON.parse(await readFile(path.join(dir, slug, "learn.json"), "utf8"));
    } catch (error) {
      throw fail(`learn.json can't be read: ${(error as Error).message}`);
    }
    const result = await checkFeed(json);
    if (!result.ok) {
      const { problem } = result;
      throw fail(problem.kind === "invalid" ? problem.message : `the feed is ${problem.kind}.`);
    }
    const { source } = result.feed;
    if (source.author !== "notablia") throw fail('source.author must be "notablia" (CF-2).');
    if (!source.description) throw fail("source.description is missing (CF-2).");
    if (!source.license) throw fail("source.license is missing (CF-2).");
    catalog.push({
      url: `${base}${slug}/learn.json`,
      title: source.title,
      description: source.description,
      itemCount: result.learnable.length + result.skipped,
    });
  }
  return catalog.sort((a, b) => a.title.localeCompare(b.title, "en"));
}

const ID = "virtual:common-feeds";
const RESOLVED = `\0${ID}`;

/** Provides the catalog as `virtual:common-feeds`; a broken feed fails the build (CF-3). */
export function commonFeeds(dir: string = FEEDS_DIR): Plugin {
  return {
    name: "notablia-common-feeds",
    resolveId(id) {
      return id === ID ? RESOLVED : undefined;
    },
    async load(id) {
      if (id !== RESOLVED) return;
      const catalog = await readCommonFeeds(dir);
      // The dev server rebuilds the catalog when a feed changes.
      for (const slug of await readdir(dir)) this.addWatchFile(path.join(dir, slug, "learn.json"));
      return `export default ${JSON.stringify(catalog)};`;
    },
  };
}
