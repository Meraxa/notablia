// DOCS-4: every internal link and anchor in the built site leads somewhere.
// It checks the built HTML, so it sees the links exactly as readers click them.
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { AstroIntegration } from "astro";

const SCHEME = /^[a-z][a-z0-9+.-]*:/i;

export interface BrokenLink {
  page: string;
  href: string;
}

function htmlFiles(dir: string): string[] {
  return readdirSync(dir, { recursive: true, encoding: "utf8" })
    .filter((file) => file.endsWith(".html"))
    .map((file) => path.join(dir, file));
}

function decode(value: string): string {
  return value.replaceAll("&amp;", "&").replaceAll("&quot;", '"').replaceAll("&#39;", "'");
}

function ids(html: string): Set<string> {
  return new Set([...html.matchAll(/\sid="([^"]*)"/g)].map((m) => decode(m[1] ?? "")));
}

/** The HTML file that serves a URL path in `outDir`, if any. */
function targetFile(outDir: string, urlPath: string): string | undefined {
  const file = path.join(outDir, decodeURIComponent(urlPath));
  if (!file.startsWith(outDir)) return;
  if (existsSync(file) && statSync(file).isFile()) return file;
  const index = path.join(file, "index.html");
  return existsSync(index) ? index : undefined;
}

/** Finds links in the built site whose page, file or anchor doesn't exist. */
export function findBrokenLinks(outDir: string): BrokenLink[] {
  const broken: BrokenLink[] = [];
  const idCache = new Map<string, Set<string>>();
  const idsOf = (file: string) => {
    let found = idCache.get(file);
    if (!found) {
      found = ids(readFileSync(file, "utf8"));
      idCache.set(file, found);
    }
    return found;
  };

  for (const file of htmlFiles(outDir)) {
    const html = readFileSync(file, "utf8");
    const page = `/${path.relative(outDir, file).split(path.sep).join("/")}`.replace(
      /index\.html$/,
      "",
    );
    for (const match of html.matchAll(/<(?:a\s[^>]*?href|img\s[^>]*?src)="([^"]*)"/g)) {
      const href = decode(match[1] ?? "");
      if (href === "" || SCHEME.test(href) || href.startsWith("//")) continue;
      const [rawPath = "", hash] = href.split("#", 2);
      const urlPath = rawPath.split("?")[0] ?? "";
      const absolute = urlPath === "" ? page : new URL(urlPath, `https://site${page}`).pathname;
      const target = targetFile(outDir, absolute);
      const anchorMissing =
        target?.endsWith(".html") && hash && !idsOf(target).has(decodeURIComponent(hash));
      if (!target || anchorMissing) broken.push({ page, href });
    }
  }
  return broken;
}

export function linkCheck(): AstroIntegration {
  return {
    name: "notablia-link-check",
    hooks: {
      "astro:build:done": ({ dir, logger }) => {
        const broken = findBrokenLinks(fileURLToPath(dir));
        if (broken.length === 0) return;
        for (const { page, href } of broken) logger.error(`${page}: broken link ${href}`);
        throw new Error(`${broken.length} broken links in the docs site.`);
      },
    },
  };
}
