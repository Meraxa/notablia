// DOCS-7: serves docs/prototypes/ unchanged at /prototypes/.
import { cpSync, createReadStream, existsSync, statSync } from "node:fs";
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
      },
      "astro:build:done": ({ dir }) => copyPrototypes(source, fileURLToPath(dir)),
    },
  };
}
