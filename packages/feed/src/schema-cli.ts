// Writes the published schema into the docs bundle (FEED-12, FEED-13), in the
// repository's JSON format.
// pnpm --filter @notablia/feed schema
import { execFileSync } from "node:child_process";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { feedSchema } from "./schema.ts";

const root = path.resolve(import.meta.dirname, "../../..");
const file = path.join(root, "docs/schema/feed-1.json");
await mkdir(path.dirname(file), { recursive: true });
await writeFile(file, `${JSON.stringify(feedSchema(), null, 2)}\n`);
execFileSync(path.join(root, "node_modules/.bin/biome"), ["format", "--write", file], {
  cwd: root,
  stdio: "ignore",
});
console.log(`Wrote ${path.relative(root, file)}.`);
