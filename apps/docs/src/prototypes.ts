// DOCS-7: serves docs/prototypes/ unchanged at /prototypes/, and every images/
// folder unchanged at its path.
import { cpSync, createReadStream, existsSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { AstroIntegration } from "astro";
import { DOCS_DIR } from "./okf";

const TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".webp": "image/webp",
  ".mp3": "audio/mpeg",
};

/** Copies the prototypes into the built site; does nothing when there are none. */
export function copyPrototypes(source: string, outDir: string): void {
  if (existsSync(source)) cpSync(source, path.join(outDir, "prototypes"), { recursive: true });
}

/** The file under `source` that `urlPath` (relative to /prototypes/) names, if any. */
export function prototypeFile(source: string, urlPath: string): string | undefined {
  const decoded = decodeURIComponent(urlPath.split("?")[0] ?? "");
  const file = path.join(source, decoded);
  if (file !== source && !file.startsWith(source + path.sep)) return;
  if (!existsSync(file)) return;
  if (statSync(file).isDirectory()) {
    const index = path.join(file, "index.html");
    return existsSync(index) ? index : undefined;
  }
  return file;
}

/** The `images/` folders in `docsDir`, as paths relative to it. */
export function imageDirs(docsDir: string): string[] {
  return readdirSync(docsDir, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isDirectory() && entry.name === "images")
    .map((entry) => path.relative(docsDir, path.join(entry.parentPath, entry.name)));
}

/** Copies every `images/` folder into the built site at its path. */
export function copyImages(docsDir: string, outDir: string): void {
  for (const dir of imageDirs(docsDir)) {
    cpSync(path.join(docsDir, dir), path.join(outDir, dir), { recursive: true });
  }
}

/** The image under `docsDir` that `urlPath` names, if it lies in an `images/` folder. */
export function imageFile(docsDir: string, urlPath: string): string | undefined {
  const decoded = decodeURIComponent(urlPath.split("?")[0] ?? "");
  const file = path.join(docsDir, decoded);
  if (!file.startsWith(docsDir + path.sep)) return;
  if (!path.relative(docsDir, file).split(path.sep).slice(0, -1).includes("images")) return;
  if (!existsSync(file) || !statSync(file).isFile()) return;
  return file;
}

export function prototypes(docsDir: string = DOCS_DIR): AstroIntegration {
  const source = path.join(docsDir, "prototypes");
  return {
    name: "notablia-prototypes",
    hooks: {
      "astro:server:setup": ({ server }) => {
        server.middlewares.use("/prototypes", (req, res, next) => {
          const file = prototypeFile(source, req.url ?? "/");
          if (!file) return next();
          res.setHeader("Content-Type", TYPES[path.extname(file)] ?? "application/octet-stream");
          createReadStream(file).pipe(res);
        });
        server.middlewares.use((req, res, next) => {
          const file = imageFile(docsDir, req.url ?? "/");
          if (!file) return next();
          res.setHeader("Content-Type", TYPES[path.extname(file)] ?? "application/octet-stream");
          createReadStream(file).pipe(res);
        });
      },
      "astro:build:done": ({ dir }) => {
        copyPrototypes(source, fileURLToPath(dir));
        copyImages(docsDir, fileURLToPath(dir));
      },
    },
  };
}
