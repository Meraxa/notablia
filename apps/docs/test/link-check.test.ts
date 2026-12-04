import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { findBrokenLinks } from "../src/link-check";

function site(pages: Record<string, string>): string {
  const dir = mkdtempSync(path.join(tmpdir(), "link-check-"));
  for (const [file, html] of Object.entries(pages)) {
    mkdirSync(path.dirname(path.join(dir, file)), { recursive: true });
    writeFileSync(path.join(dir, file), html);
  }
  return dir;
}

describe("DOCS-4: broken links fail the build", () => {
  it("accepts links to existing pages, anchors, files and other sites", () => {
    const dir = site({
      "index.html": `<a href="/a/">a</a><a href="/a/#part">part</a><a href="#top">top</a>
        <a href="/prototypes/M2/x.html">x</a><a href="https://example.org/missing">ext</a><h1 id="top"></h1>
        <img alt="" src="/a/images/x.png">`,
      "a/index.html": `<h2 id="part">Part</h2><a href="../">home</a>`,
      "a/images/x.png": "png",
      "prototypes/M2/x.html": "x",
    });
    expect(findBrokenLinks(dir)).toEqual([]);
  });

  it("reports missing pages, files and anchors", () => {
    const dir = site({
      "index.html": `<a href="/missing/">1</a><a href="/a/#nope">2</a><a href="#gone">3</a>
        <a href="/prototypes/M9/x.html">4</a><img alt="" src="/a/images/gone.png">`,
      "a/index.html": `<h2 id="part">Part</h2>`,
    });
    expect(findBrokenLinks(dir)).toEqual([
      { page: "/", href: "/missing/" },
      { page: "/", href: "/a/#nope" },
      { page: "/", href: "#gone" },
      { page: "/", href: "/prototypes/M9/x.html" },
      { page: "/", href: "/a/images/gone.png" },
    ]);
  });
});
