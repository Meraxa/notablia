// Fills in the revision of every item notablia learns in a feed file, in place.
// pnpm --filter @notablia/feed revisions <file>
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { isLearnable } from "./kinds/index.ts";
import { revision } from "./revision.ts";

const [arg] = process.argv.slice(2);
if (!arg) {
  console.error("Usage: pnpm --filter @notablia/feed revisions <learn.json>");
  process.exit(2);
}
// pnpm runs the script in the package; a relative path means the caller's directory.
const file = path.resolve(process.env.INIT_CWD ?? process.cwd(), arg);
const feed = JSON.parse(await readFile(file, "utf8")) as { items?: unknown };
if (!Array.isArray(feed.items)) {
  console.error(`${file} has no items.`);
  process.exit(1);
}
let changed = 0;
for (const item of feed.items as Array<Record<string, unknown>>) {
  if (typeof item.kind !== "string" || typeof item.policy !== "string") continue;
  if (!isLearnable({ kind: item.kind, policy: item.policy })) continue;
  let next: string;
  try {
    next = await revision(item as { kind: string });
  } catch {
    // A field the revision needs is missing; checking the feed names it.
    continue;
  }
  if (item.revision !== next) {
    item.revision = next;
    changed++;
  }
}
await writeFile(file, `${JSON.stringify(feed, null, 2)}\n`);
console.log(`${changed} of ${feed.items.length} revisions updated in ${file}.`);
