// Fills in the revision of every item notablia learns in a feed file, in place.
// pnpm --filter @notablia/feed revisions <file>
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fillRevisions } from "./file.ts";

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
// A wrong revision is replaced too: the tool is how an author fixes one.
const changed = await fillRevisions(feed, { replace: true });
await writeFile(file, `${JSON.stringify(feed, null, 2)}\n`);
console.log(`${changed} of ${feed.items.length} revisions updated in ${file}.`);
