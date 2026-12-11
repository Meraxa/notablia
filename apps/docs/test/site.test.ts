// Checks the rules of docs/architecture/docs-site.md against the built site.
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { findBrokenLinks } from "../src/link-check";
import { DOCS_DIR, pageUrl, REPO_URL } from "../src/okf";

const DIST = fileURLToPath(new URL("../dist/", import.meta.url));

const markdownFiles = readdirSync(DOCS_DIR, { recursive: true, encoding: "utf8" })
  .filter((file) => file.endsWith(".md"))
  .map((file) => file.split(path.sep).join("/"));

function page(url: string): string {
  return readFileSync(path.join(DIST, url, "index.html"), "utf8");
}

/** The first match of `pattern`'s first group, so failures print a value, not a page. */
function find(html: string, pattern: RegExp): string | undefined {
  return pattern.exec(html)?.[1];
}

function sidebar(html: string): string {
  return /<nav[^>]*aria-label="Main"[\s\S]*?<\/nav>/.exec(html)?.[0] ?? "";
}

describe("DOCS-1: every Markdown file is published, and nothing else", () => {
  it("serves each file in docs/ at its URL", () => {
    for (const file of markdownFiles) expect(() => page(pageUrl(file)), file).not.toThrow();
  });

  it("builds no other pages", () => {
    const pages = readdirSync(DIST, { recursive: true, encoding: "utf8" })
      .filter((file) => file.endsWith("index.html") && !file.startsWith("prototypes"))
      .map((file) => `/${file.split(path.sep).join("/")}`.replace(/index\.html$/, ""));
    expect(pages.sort()).toEqual(markdownFiles.map(pageUrl).sort());
  });
});

describe("DOCS-2: titles and descriptions", () => {
  it("takes an index page's title and description from the parent index", () => {
    const html = page("/guide/getting-started/");
    expect(find(html, /<title>([^<]*)<\/title>/)).toBe("Getting started | notablia docs");
    expect(find(html, /<h1[^>]*>([^<]*)<\/h1>/)).toBe("Getting started");
    expect(find(html, /<meta name="description" content="([^"]*)"/)).toBe(
      "Create an account, install the app, add your first source and run your first session.",
    );
  });

  it("shows the title once, not again from the page's own heading", () => {
    expect(page("/vision/").match(/<h1/g)).toHaveLength(1);
  });
});

describe("DOCS-3: the sidebar follows the index files", () => {
  it("lists the root index sections as groups, in order", () => {
    const labels = [
      ...sidebar(page("/")).matchAll(/<summary[\s\S]*?class="group-label"[\s\S]*?>([^<]+)</g),
    ];
    expect(labels.map((m) => m[1]?.trim()).slice(0, 4)).toEqual([
      "Product",
      "User guide",
      "Getting started",
      "Daily learning",
    ]);
  });

  it("keeps the order of an index's entries", () => {
    const nav = sidebar(page("/"));
    const order = [
      "/architecture/stack/",
      "/architecture/docs-site/",
      "/architecture/infrastructure/",
    ];
    const positions = order.map((href) => nav.indexOf(`href="${href}"`));
    expect(positions.every((p) => p >= 0)).toBe(true);
    expect([...positions].sort((a, b) => a - b)).toEqual(positions);
  });
});

describe("DOCS-4: links", () => {
  it("has no broken links or anchors", () => {
    expect(findBrokenLinks(DIST)).toEqual([]);
  });

  it("rewrites links to .md files and directories", () => {
    const hrefs = [
      ...page("/guide/getting-started/what-is-notablia/").matchAll(/href="([^"]*)"/g),
    ].map((m) => m[1]);
    expect(hrefs).toContain("/guide/authors/how-notes-become-items/");
    expect(hrefs).toContain("/guide/content/");
    expect(hrefs.filter((href) => href?.startsWith("/") && /\.md($|#)/.test(href))).toEqual([]);
  });
});

describe("DOCS-5: planned pages", () => {
  it("shows the notice with the milestone and a link to the milestones", () => {
    expect(
      find(page("/guide/learning/offline-and-devices/"), /(Planned: [^<]*<a href="[^"]*">)/),
    ).toBe(
      'Planned: this page describes a feature that arrives with milestone M5. See <a href="/milestones/">',
    );
  });

  it("marks the sidebar entry as planned", () => {
    const entry = find(
      sidebar(page("/")),
      /(<a href="\/guide\/learning\/offline-and-devices\/"[\s\S]*?<\/a>)/,
    );
    expect(
      entry
        ?.replace(/<[^>]*>/g, " ")
        .replace(/\s+/g, " ")
        .trim(),
    ).toBe("Learn offline and on several devices Planned");
  });

  it("shows no notice on a page without the key", () => {
    expect(page("/vision/").includes("Planned: this page describes")).toBe(false);
  });
});

describe("DOCS-6: draft badge", () => {
  it("shows a Draft badge on draft pages only", () => {
    expect(page("/vision/").includes("okf-draft")).toBe(true);
    expect(page("/architecture/stack/").includes("okf-draft")).toBe(false);
  });
});

describe("DOCS-8: Mermaid diagrams", () => {
  it("turns Mermaid code blocks into diagrams", () => {
    expect(page("/vision/").match(/<pre class="mermaid">/g)).toHaveLength(3);
  });
});

describe("DOCS-9: source links", () => {
  it("links every page to its source file on GitHub", () => {
    for (const file of markdownFiles) {
      const editLink = `href="${REPO_URL}/edit/main/docs/${file}"`;
      expect(page(pageUrl(file)).includes(editLink), file).toBe(true);
    }
  });
});
