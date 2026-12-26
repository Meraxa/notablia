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

describe("UP-12: the workflow that uploads a repository", () => {
  const workflow = readFileSync(path.join(SKILL_DIR, "scripts/upload.yml"), "utf8");

  it("is the one the guide shows", () => {
    const guide = readFileSync(
      fileURLToPath(
        new URL("../../../docs/guide/authors/upload-from-a-repository.md", import.meta.url),
      ),
      "utf8",
    );
    const shown = /^ {3}```yaml\n([\s\S]*?)^ {3}```$/m.exec(guide)?.[1];
    expect(shown?.replace(/^ {3}/gm, "")).toBe(workflow);
  });

  it("uploads after it built the list, and only then commits what that changed", () => {
    const { jobs, permissions } = parse(workflow) as {
      permissions: unknown;
      jobs: { upload: { steps: Array<{ run?: string }> } };
    };
    const runs = jobs.upload.steps.flatMap(({ run }) => (run ? [run.split("\n")[0]] : []));
    expect(runs).toEqual(["node vocabulary.mjs", "node upload.mjs", "git add words notablia.json"]);
    expect(permissions).toEqual({ contents: "write" });
  });
});
