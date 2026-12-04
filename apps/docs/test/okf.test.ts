import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  buildSidebar,
  indexPageMeta,
  pageData,
  pageUrl,
  parseIndex,
  REPO_URL,
  resolveLink,
} from "../src/okf";
import { copyImages, copyPrototypes, imageFile, prototypeFile } from "../src/prototypes";

const FIXTURE = fileURLToPath(new URL("./fixtures/docs/", import.meta.url));

describe("DOCS-1: page URLs", () => {
  it.each([
    ["index.md", "/"],
    ["vision.md", "/vision/"],
    ["guide/index.md", "/guide/"],
    ["guide/getting-started/what-is-notablia.md", "/guide/getting-started/what-is-notablia/"],
  ])("serves %s at %s", (file, url) => {
    expect(pageUrl(file)).toBe(url);
  });
});

describe("DOCS-2: titles of index pages", () => {
  it("takes an index page's title and description from its entry in the parent index", () => {
    expect(indexPageMeta(FIXTURE).get("guide/index.md")).toEqual({
      title: "User guide",
      description: "What you do.",
    });
    expect(pageData("guide/index.md", {}, indexPageMeta(FIXTURE))).toMatchObject({
      title: "User guide",
      description: "What you do.",
    });
  });

  it("keeps a title from frontmatter", () => {
    const data = pageData("vision.md", { title: "Vision" }, indexPageMeta(FIXTURE));
    expect(data.title).toBe("Vision");
  });
});

describe("DOCS-3: sidebar", () => {
  it("parses the sections and entries of an index", () => {
    const sections = parseIndex(readFileSync(path.join(FIXTURE, "index.md"), "utf8"), "index.md");
    expect(sections.map((s) => s.heading)).toEqual(["Product", "User guide"]);
    expect(sections[1]?.entries[0]).toEqual({
      title: "User guide",
      description: "What you do.",
      target: "guide/index.md",
      isDirectory: true,
    });
  });

  it("follows the index files, without repeating a group that holds one directory", () => {
    expect(buildSidebar(FIXTURE)).toEqual([
      { label: "Product", items: [{ label: "Vision", link: "/vision/" }] },
      {
        label: "User guide",
        items: [
          {
            label: "Later",
            link: "/guide/later/",
            badge: { text: "Planned", variant: "caution" },
          },
          { label: "Now", link: "/guide/now/" },
        ],
      },
    ]);
  });
});

describe("DOCS-4: links", () => {
  it.each([
    ["vision.md", "./milestones.md", "/milestones/"],
    ["guide/a/page.md", "../../vision.md#why", "/vision/#why"],
    ["guide/a/page.md", "./other.md", "/guide/a/other/"],
    ["guide/index.md", "./getting-started/", "/guide/getting-started/"],
    ["development/documentation.md", "./", "/development/"],
    ["guide/a/page.md", "../../prototypes/M2/sign-in.html", "/prototypes/M2/sign-in.html"],
    ["vision.md", "../README.md", `${REPO_URL}/blob/main/README.md`],
  ])("in %s, %s leads to %s", (from, href, url) => {
    expect(resolveLink(from, href)).toBe(url);
  });

  it.each([
    "#layers",
    "https://example.org/a.md",
    "mailto:someone@example.org",
    "/already/absolute/",
  ])("leaves %s as it is", (href) => {
    expect(resolveLink("vision.md", href)).toBeUndefined();
  });
});

describe("DOCS-5: planned pages", () => {
  it("adds the planned notice with the milestone and a link to the milestones", () => {
    const data = pageData("guide/later.md", { "x-notablia-planned": "M4" }, new Map());
    expect(data.banner).toEqual({
      content: expect.stringMatching(/milestone M4\..*<a href="\/milestones\/">Milestones<\/a>/),
    });
  });

  it("adds no notice to a page without the key", () => {
    expect(pageData("guide/now.md", {}, new Map()).banner).toBeUndefined();
  });
});

describe("DOCS-7: prototypes", () => {
  it("copies docs/prototypes/ unchanged to /prototypes/", () => {
    const out = mkdtempSync(path.join(tmpdir(), "docs-site-"));
    copyPrototypes(path.join(FIXTURE, "prototypes"), out);
    expect(readFileSync(path.join(out, "prototypes/M2/index.html"), "utf8")).toBe(
      readFileSync(path.join(FIXTURE, "prototypes/M2/index.html"), "utf8"),
    );
  });

  it("serves prototype files in development, and nothing outside the folder", () => {
    const source = path.join(FIXTURE, "prototypes");
    expect(prototypeFile(source, "/M2/")).toBe(path.join(source, "M2/index.html"));
    expect(prototypeFile(source, "/M2/missing.html")).toBeUndefined();
    expect(prototypeFile(source, "/../vision.md")).toBeUndefined();
  });
});

describe("DOCS-7: images", () => {
  function docsWithImage() {
    const docs = mkdtempSync(path.join(tmpdir(), "docs-"));
    mkdirSync(path.join(docs, "guide/start/images"), { recursive: true });
    writeFileSync(path.join(docs, "guide/start/images/screen.png"), "png");
    writeFileSync(path.join(docs, "guide/start/page.md"), "# Page");
    return docs;
  }

  it("copies every images/ folder unchanged to its path", () => {
    const docs = docsWithImage();
    const out = mkdtempSync(path.join(tmpdir(), "docs-site-"));
    copyImages(docs, out);
    expect(readFileSync(path.join(out, "guide/start/images/screen.png"), "utf8")).toBe("png");
    expect(existsSync(path.join(out, "guide/start/page.md"))).toBe(false);
  });

  it("serves images in development, and nothing outside an images/ folder", () => {
    const docs = docsWithImage();
    expect(imageFile(docs, "/guide/start/images/screen.png")).toBe(
      path.join(docs, "guide/start/images/screen.png"),
    );
    expect(imageFile(docs, "/guide/start/page.md")).toBeUndefined();
    expect(imageFile(docs, "/guide/start/images/missing.png")).toBeUndefined();
    expect(imageFile(docs, "/guide/start/images/../../../../etc/passwd")).toBeUndefined();
  });

  it("resolves a relative image path to the published image", () => {
    expect(resolveLink("guide/start/page.md", "./images/screen.png")).toBe(
      "/guide/start/images/screen.png",
    );
  });
});

describe("DOCS-9: edit links", () => {
  it("links every page to its source file on GitHub", () => {
    expect(pageData("guide/now.md", {}, new Map()).editUrl).toBe(
      `${REPO_URL}/edit/main/docs/guide/now.md`,
    );
  });
});
