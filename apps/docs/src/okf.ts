// Reads the OKF bundle in docs/: index files, frontmatter, and how source paths
// map to the site's URLs. Rules: docs/architecture/docs-site.md
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parse as parseYaml } from "yaml";

export const REPO_URL = "https://github.com/Meraxa/notablia";

/** The repository's docs/ directory, with a trailing separator. */
export const DOCS_DIR = fileURLToPath(new URL("../../../docs/", import.meta.url));

export interface IndexEntry {
  title: string;
  description: string;
  /** Docs-relative path of the linked concept; a directory entry points at its index.md. */
  target: string;
  isDirectory: boolean;
}

export interface IndexSection {
  heading: string;
  entries: IndexEntry[];
}

export interface PageMeta {
  title: string;
  description: string;
}

type Frontmatter = Record<string, unknown>;

const ENTRY = /^\*\s+\[(.+?)\]\((.+?)\)\s+-\s+(.*)$/;
const SCHEME = /^[a-z][a-z0-9+.-]*:/i;

/** Parses an OKF index file into its `#` sections and their entries. */
export function parseIndex(markdown: string, indexPath: string): IndexSection[] {
  const sections: IndexSection[] = [];
  for (const line of stripFrontmatter(markdown).split("\n")) {
    const heading = /^#\s+(.+)$/.exec(line);
    if (heading?.[1]) {
      sections.push({ heading: heading[1].trim(), entries: [] });
      continue;
    }
    const entry = ENTRY.exec(line);
    const section = sections.at(-1);
    if (!entry || !section) continue;
    const [, title = "", href = "", description = ""] = entry;
    const isDirectory = href.endsWith("/");
    const resolved = resolveDocsPath(indexPath, href);
    section.entries.push({
      title,
      description: description.trim(),
      target: isDirectory ? path.posix.join(resolved, "index.md") : resolved,
      isDirectory,
    });
  }
  return sections;
}

/** Resolves `href` against the docs-relative file `from`; the result may start with `../`. */
export function resolveDocsPath(from: string, href: string): string {
  const joined = path.posix.join(path.posix.dirname(from), href);
  const normalized = path.posix.normalize(joined);
  return normalized === "." ? "" : normalized.replace(/\/$/, "");
}

/** DOCS-1: `vision.md` → `/vision/`, `guide/index.md` → `/guide/`, `index.md` → `/`. */
export function pageUrl(docsPath: string): string {
  const withoutExt = docsPath.replace(/\.md$/, "");
  const withoutIndex = withoutExt === "index" ? "" : withoutExt.replace(/\/index$/, "");
  return withoutIndex === "" ? "/" : `/${withoutIndex}/`;
}

/**
 * DOCS-4: rewrites a link in the docs-relative file `from` to the published URL.
 * Returns `undefined` for links that stay as they are: other schemes, absolute
 * paths and same-page anchors.
 */
export function resolveLink(from: string, url: string): string | undefined {
  if (url === "" || url.startsWith("#") || url.startsWith("/") || SCHEME.test(url)) return;
  const match = /^([^?#]*)(.*)$/.exec(url);
  const pathPart = match?.[1] ?? "";
  const suffix = match?.[2] ?? "";
  const resolved = resolveDocsPath(from, pathPart);

  // Outside docs/ nothing is published (DOCS-1), so link to the file on GitHub.
  if (resolved.startsWith("../") || resolved === "..") {
    const repoPath = path.posix.normalize(path.posix.join("docs", resolved));
    return `${REPO_URL}/blob/main/${repoPath}${suffix}`;
  }
  if (pathPart.endsWith(".md")) return pageUrl(resolved) + suffix;
  const isDirectory = pathPart === "" || pathPart === "." || pathPart.endsWith("/");
  if (isDirectory) return pageUrl(path.posix.join(resolved, "index.md")) + suffix;
  // Prototypes and other assets keep their path (DOCS-7).
  return `/${resolved}${suffix}`;
}

export function readFrontmatter(docsDir: string, docsPath: string): Frontmatter {
  const file = path.join(docsDir, docsPath);
  if (!existsSync(file)) return {};
  const match = /^---\r?\n([\s\S]*?)\r?\n---/.exec(readFileSync(file, "utf8"));
  const data: unknown = match?.[1] ? parseYaml(match[1]) : undefined;
  return data && typeof data === "object" ? (data as Frontmatter) : {};
}

function stripFrontmatter(markdown: string): string {
  return markdown.replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n/, "");
}

function readIndex(docsDir: string, indexPath: string): IndexSection[] {
  const file = path.join(docsDir, indexPath);
  return existsSync(file) ? parseIndex(readFileSync(file, "utf8"), indexPath) : [];
}

/**
 * DOCS-2: title and description of every index.md, taken from its entry in the
 * parent directory's index. Walks the indexes from the root.
 */
export function indexPageMeta(docsDir: string): Map<string, PageMeta> {
  const meta = new Map<string, PageMeta>();
  const visit = (indexPath: string) => {
    for (const section of readIndex(docsDir, indexPath)) {
      for (const entry of section.entries) {
        if (!entry.isDirectory || meta.has(entry.target)) continue;
        meta.set(entry.target, { title: entry.title, description: entry.description });
        visit(entry.target);
      }
    }
  };
  visit("index.md");
  return meta;
}

/** The title Starlight shows for a page: frontmatter first, then the parent index. */
export function pageTitle(docsDir: string, docsPath: string): string | undefined {
  const title = readFrontmatter(docsDir, docsPath).title;
  return typeof title === "string" ? title : indexPageMeta(docsDir).get(docsPath)?.title;
}

/** The milestone in `x-notablia-planned`, if the page has one. */
export function plannedMilestone(data: Frontmatter): string | undefined {
  const value = data["x-notablia-planned"];
  return typeof value === "string" && value !== "" ? value : undefined;
}

/** DOCS-5: the notice above a planned page. */
export function plannedNotice(milestone: string): string {
  return `Planned: this page describes a feature that arrives with milestone ${milestone}. See <a href="/milestones/">Milestones</a>.`;
}

/**
 * Adds what Starlight needs to a page's frontmatter: the title and description
 * of an index without frontmatter (DOCS-2), the planned notice (DOCS-5) and the
 * link to the source file (DOCS-9).
 */
export function pageData(
  docsPath: string,
  data: Frontmatter,
  indexMeta: Map<string, PageMeta>,
): Frontmatter {
  const result: Frontmatter = { ...data };
  const meta = indexMeta.get(docsPath);
  if (result.title === undefined && meta) {
    result.title = meta.title;
    result.description ??= meta.description;
  }
  result.editUrl = `${REPO_URL}/edit/main/docs/${docsPath}`;
  const milestone = plannedMilestone(data);
  if (milestone) result.banner = { content: plannedNotice(milestone) };
  return result;
}

export type SidebarItem =
  | { label: string; link: string; badge?: { text: string; variant: "caution" } }
  | { label: string; items: SidebarItem[]; collapsed?: boolean };

/**
 * DOCS-3: the sidebar, built from the index files. Each section of the root
 * index is a group and each directory entry a nested group. An index with a
 * single section, or a section with a single directory, shows its entries
 * directly instead of adding a level that repeats the same name.
 */
export function buildSidebar(docsDir: string = DOCS_DIR): SidebarItem[] {
  const entryItem = (entry: IndexEntry, depth: number): SidebarItem => {
    if (entry.isDirectory) {
      return {
        label: entry.title,
        items: directoryItems(entry.target, depth + 1),
        collapsed: depth > 0,
      };
    }
    const planned = plannedMilestone(readFrontmatter(docsDir, entry.target));
    return {
      label: entry.title,
      link: pageUrl(entry.target),
      ...(planned ? { badge: { text: "Planned", variant: "caution" as const } } : {}),
    };
  };

  const directoryItems = (indexPath: string, depth: number): SidebarItem[] => {
    const groups = readIndex(docsDir, indexPath).map((section) => ({
      label: section.heading,
      items: section.entries.map((entry) => entryItem(entry, depth)),
    }));
    return groups.length === 1 && groups[0] ? groups[0].items : groups;
  };

  return readIndex(docsDir, "index.md").map((section) => {
    const items = section.entries.map((entry) => entryItem(entry, 0));
    const only = items.length === 1 ? items[0] : undefined;
    return { label: section.heading, items: only && "items" in only ? only.items : items };
  });
}
