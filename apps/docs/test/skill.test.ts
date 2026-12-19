// Checks the public skill and its zip (docs/architecture/docs-site.md, DOCS-10;
// docs/architecture/hosted-sources.md, HOST-16).
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { unzipSync } from "fflate";
import { describe, expect, it } from "vitest";
import { parse } from "yaml";
import { SKILL_DIR, SKILL_ZIP, skillFiles } from "../src/skill";

const DIST = fileURLToPath(new URL("../dist/", import.meta.url));

describe("DOCS-10: the public skill is published as a zip", () => {
  const zip = unzipSync(readFileSync(path.join(DIST, SKILL_ZIP)));

  it("holds the folder notablia-feed/ with SKILL.md at its root", () => {
    expect(Object.keys(zip)).toContain("notablia-feed/SKILL.md");
    for (const name of Object.keys(zip)) expect(name).toMatch(/^notablia-feed\//);
  });

  it("holds every file of the skill byte for byte, and nothing else", () => {
    const files = skillFiles();
    expect(Object.keys(zip).sort()).toEqual(Object.keys(files).sort());
    for (const [name, content] of Object.entries(files)) {
      expect(Buffer.from(zip[name] ?? []).equals(Buffer.from(content)), name).toBe(true);
    }
  });
});

describe("HOST-16: the skill's frontmatter", () => {
  const text = readFileSync(path.join(SKILL_DIR, "SKILL.md"), "utf8");
  const frontmatter = parse(/^---\n([\s\S]*?)\n---\n/.exec(text)?.[1] ?? "") as Record<
    string,
    unknown
  >;

  it("holds only name and description, as Claude's apps require", () => {
    expect(Object.keys(frontmatter).sort()).toEqual(["description", "name"]);
  });

  it("names the skill after its folder", () => {
    expect(frontmatter.name).toBe(path.basename(SKILL_DIR));
  });
});
