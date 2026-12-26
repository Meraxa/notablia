// DOCS-10: packs the public skill .agents/skills/notablia-feed/ into
// /skills/notablia-feed.zip, with the folder notablia-feed/ at the zip's root.
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { AstroIntegration } from "astro";
import { zipSync } from "fflate";

/** The public skill's folder in the repository (HOST-16). */
export const SKILL_DIR = fileURLToPath(
  new URL("../../../.agents/skills/notablia-feed/", import.meta.url),
);

/** Where the site serves the zip. */
export const SKILL_ZIP = "skills/notablia-feed.zip";

/** Every file of the skill by its path in the zip, such as `notablia-feed/SKILL.md`. */
export function skillFiles(dir: string = SKILL_DIR): Record<string, Uint8Array> {
  const name = path.basename(dir);
  const files: Record<string, Uint8Array> = {};
  for (const entry of readdirSync(dir, { recursive: true, withFileTypes: true })) {
    if (!entry.isFile()) continue;
    const file = path.join(entry.parentPath, entry.name);
    const inZip = [name, ...path.relative(dir, file).split(path.sep)].join("/");
    files[inZip] = readFileSync(file);
  }
  return files;
}

// A fixed date, so the same skill always gives the same zip. Zip dates have no
// time zone, and fflate writes the local time, so the date is local too.
const MTIME = new Date(2026, 0, 1);

/** The zip of the skill. */
export function packSkill(dir: string = SKILL_DIR): Uint8Array {
  return zipSync(skillFiles(dir), { level: 9, mtime: MTIME });
}

export function skill(dir: string = SKILL_DIR): AstroIntegration {
  return {
    name: "notablia-skill",
    hooks: {
      "astro:server:setup": ({ server }) => {
        server.middlewares.use(`/${SKILL_ZIP}`, (_req, res) => {
          res.setHeader("Content-Type", "application/zip");
          res.end(packSkill(dir));
        });
      },
      "astro:build:done": ({ dir: outDir }) => {
        const file = path.join(fileURLToPath(outDir), SKILL_ZIP);
        mkdirSync(path.dirname(file), { recursive: true });
        writeFileSync(file, packSkill(dir));
      },
    },
  };
}
