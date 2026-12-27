// Uploads learn.json and the files it names to the notablia app.
//
//   NOTABLIA_TOKEN=notablia_… node upload.mjs [--source <ID> | --new] [--review]
//
// It sends the learn.json next to this file to the source that notablia.json
// names. Without notablia.json, it finds the source by its title, or adds a new
// one, and writes notablia.json, which belongs in git. Needs only Node.
//
// --review is for content the user hasn't seen, such as a course an agent wrote:
// it waits in notablia until the user adds or accepts it.
//
// The rules: https://docs.notablia.dev/architecture/uploads/ (UP-1 to UP-4, UP-13)
import { createHash } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { createInterface } from "node:readline/promises";
import { setTimeout as wait } from "node:timers/promises";
import { parseArgs } from "node:util";
import { gzipSync } from "node:zlib";

const ROOT = import.meta.dirname;
/** Another address reaches the local stack or a preview. */
const ADDRESS = process.env.NOTABLIA_URL ?? "https://mcp.notablia.dev/upload";
const TOKEN = process.env.NOTABLIA_TOKEN?.trim() ?? "";
const MAX_SOUND_BYTES = 4 * 1024 * 1024;
const MAX_IMAGE_BYTES = 2 * 1024 * 1024;
const AT_ONCE = 4;
/** Files notablia is asked about at once: with sounds and pictures, a list can have more. */
const ASKED_AT_ONCE = 5000;
const TRIES = 3;

const number = (value) => value.toLocaleString("en");
const count = (value, one) => `${number(value)} ${one}${value === 1 ? "" : "s"}`;

/** Something the user can act on: shown as it is, without a stack trace. */
class Problem extends Error {}

function read(name) {
  try {
    return readFileSync(path.join(ROOT, name));
  } catch (error) {
    if (error.code === "ENOENT") return null;
    throw error;
  }
}

function readJson(name) {
  const bytes = read(name);
  if (bytes === null) return null;
  try {
    return JSON.parse(bytes.toString("utf8").replace(/^\uFEFF/, ""));
  } catch (error) {
    throw new Problem(`${name} isn't valid JSON: ${error.message}`);
  }
}

/** The files a value of the feed names, at any depth, such as in the steps of a lesson. */
function* namedFiles(value, field = "") {
  if (typeof value !== "object" || value === null) return;
  if (typeof value.src === "string" && typeof value.sha256 === "string") {
    yield { src: value.src, sha256: value.sha256, image: field === "image" };
    return;
  }
  for (const [name, inner] of Object.entries(value)) {
    if (!name.startsWith("x-")) yield* namedFiles(inner, name);
  }
}

/** The files the feed's items name, each once, by its hash (UP-4). */
function readFiles(feed) {
  const files = new Map();
  const problems = [];
  for (const item of feed.items) {
    for (const { src, sha256, image } of namedFiles(item)) {
      if (files.has(sha256)) continue;
      const bytes = read(src);
      if (bytes === null) problems.push(`${src} is missing.`);
      else if (createHash("sha256").update(bytes).digest("hex") !== sha256) {
        problems.push(`${src} isn't the file learn.json names. Build learn.json again.`);
      } else if (image && bytes.length > MAX_IMAGE_BYTES) {
        problems.push(`${src} is larger than 2 MB, the most for a picture.`);
      } else if (bytes.length > MAX_SOUND_BYTES) problems.push(`${src} is larger than 4 MB.`);
      files.set(sha256, { src, image });
    }
  }
  if (problems.length > 0) {
    const shown = problems.slice(0, 50);
    if (problems.length > shown.length) shown.push(`… and ${problems.length - shown.length} more.`);
    throw new Problem(shown.join("\n"));
  }
  return files;
}

/** Sends a request below the address, and returns the answer's JSON. */
async function send(method, below = "", { body, query = {}, tries = TRIES } = {}) {
  const url = new URL(ADDRESS);
  url.pathname += below;
  for (const [name, value] of Object.entries(query)) url.searchParams.set(name, value);
  for (let attempt = 1; ; attempt++) {
    let failure;
    try {
      const response = await fetch(url, {
        method,
        headers: { authorization: `Bearer ${TOKEN}` },
        ...(body === undefined ? {} : { body }),
      });
      const text = await response.text();
      if (response.status === 204) return null;
      let answer;
      try {
        answer = JSON.parse(text);
      } catch {
        // An error page of something else than notablia.
      }
      if (response.ok && answer) return answer;
      failure = new Problem(
        answer?.error ??
          `Something else than notablia answered for ${url.host} (${response.status}). Some company networks block new websites; an upload from GitHub isn't affected.`,
      );
      if (response.status < 500) throw failure;
    } catch (error) {
      if (error === failure) throw error;
      const reason = error.cause?.message ?? error.message;
      failure = new Problem(`notablia can't be reached at ${url.host}: ${reason}`);
    }
    if (attempt >= tries) throw failure;
    await wait(attempt * 1000);
  }
}

/** Asks which of these sources the list belongs to; null for a new one (UP-3). */
async function ask(title, sources) {
  const kinds = { file: "from a file", agent: "from an agent", repository: "from a repository" };
  console.log(`You already have ${sources.length === 1 ? "a source" : "sources"} "${title}":`);
  for (const [index, { id, origin, items }] of sources.entries()) {
    console.log(`  ${index + 1}. ${kinds[origin] ?? origin}, ${count(items, "item")} (${id})`);
  }
  console.log("Updating one keeps its progress. From then on, only this repository changes it.");
  const lines = createInterface({ input: process.stdin, output: process.stdout });
  try {
    for (;;) {
      const answer = (
        await lines.question(
          `Update which one? 1 to ${sources.length}, or "new" for a new source: `,
        )
      ).trim();
      if (answer.toLowerCase() === "new") return null;
      const chosen = /^\d+$/.test(answer) ? sources[Number(answer) - 1] : undefined;
      if (chosen) return chosen.id;
    }
  } finally {
    lines.close();
  }
}

/** The ID of the source to update, or null for a new one (UP-2, UP-3). */
async function findSource(title, options) {
  if (options.source && options.new) throw new Problem("Use either --source or --new, not both.");
  if (options.source) return options.source;
  if (options.new) return null;
  const saved = readJson("notablia.json");
  if (saved !== null) {
    if (typeof saved?.source === "string") return saved.source;
    throw new Problem('notablia.json names no source. It holds { "source": "<source ID>" }.');
  }
  const { sources } = await send("GET");
  const same = sources.filter((source) => source.title === title);
  if (same.length === 0) return null;
  if (process.stdin.isTTY && process.stdout.isTTY) return ask(title, same);
  if (same.length === 1) return same[0].id;
  const ids = same.map(({ id, origin }) => `  ${id} (${origin})`).join("\n");
  throw new Problem(
    `You have ${same.length} sources "${title}":\n${ids}\nName the right one in notablia.json, as { "source": "<ID>" }, and commit it.`,
  );
}

/** Sends the files notablia doesn't have yet, and says what it sent, such as "12 sounds" (UP-4). */
async function sendFiles(files) {
  if (files.size === 0) return null;
  const hashes = [...files.keys()];
  const missing = [];
  for (let at = 0; at < hashes.length; at += ASKED_AT_ONCE) {
    const answer = await send("POST", "/files", {
      body: JSON.stringify({ files: hashes.slice(at, at + ASKED_AT_ONCE) }),
    });
    missing.push(...answer.missing);
  }
  if (missing.length === 0) return null;
  const onlySounds = missing.every((sha256) => !files.get(sha256)?.image);
  const what = count(missing.length, onlySounds ? "sound" : "file");
  console.log(`Sending ${what} …`);
  const queue = missing.values();
  let sent = 0;
  let stopped = false;
  await Promise.all(
    Array.from({ length: AT_ONCE }, async () => {
      for (const sha256 of queue) {
        if (stopped) return;
        const { src } = files.get(sha256);
        try {
          await send("PUT", `/files/${sha256}`, { body: read(src) });
        } catch (error) {
          stopped = true;
          throw error instanceof Problem ? new Problem(`${src}: ${error.message}`) : error;
        }
        sent++;
        if (sent % 500 === 0) console.log(`  ${number(sent)} of ${number(missing.length)}`);
      }
    }),
  );
  return what;
}

async function upload() {
  let options;
  try {
    options = parseArgs({
      options: {
        source: { type: "string" },
        new: { type: "boolean" },
        review: { type: "boolean" },
      },
    }).values;
  } catch (error) {
    throw new Problem(error.message);
  }
  const feed = readJson("learn.json");
  if (feed === null) {
    throw new Problem(
      "learn.json is missing. Build it first, for a word list with: node vocabulary.mjs",
    );
  }
  const title = feed?.source?.title;
  if (typeof title !== "string" || !Array.isArray(feed.items)) {
    throw new Problem("learn.json isn't a notablia feed: it has no title or no items.");
  }
  if (TOKEN === "") {
    throw new Problem(
      "NOTABLIA_TOKEN is empty. In notablia, select the button with your initial, then Agents and repositories → Create a token. Run: NOTABLIA_TOKEN=notablia_… node upload.mjs",
    );
  }
  const files = readFiles(feed);

  const source = await findSource(title, options);
  const sent = await sendFiles(files);
  const stored = await send("POST", "", {
    body: gzipSync(JSON.stringify(feed)),
    query: { ...(source !== null && { source }), ...(options.review && { review: "1" }) },
    // A new source whose answer got lost would be there twice after another try.
    ...(source === null && { tries: 1 }),
  });

  const uploaded = sent ? `, ${sent} uploaded` : "";
  const { added, changed, removed } = stored;
  console.log(
    stored.result === "unchanged"
      ? `${title}: Nothing changed${uploaded}.`
      : `${title}: ${number(added)} new, ${number(changed)} changed, ${number(removed)} removed${uploaded}.`,
  );
  if (stored.result === "waits-to-be-added") {
    console.log("It waits in notablia until you add it.");
  } else if (stored.result === "waits") {
    console.log(
      options.review
        ? "It waits in notablia until you accept it."
        : "Update automatically is off, so the changes wait for you in notablia.",
    );
  }
  if (!existsSync(path.join(ROOT, "notablia.json"))) {
    writeFileSync(
      path.join(ROOT, "notablia.json"),
      `${JSON.stringify({ source: stored.source }, null, 2)}\n`,
    );
    console.log("notablia.json now names the source. Commit it.");
  }
}

try {
  await upload();
} catch (error) {
  console.error(error instanceof Problem ? error.message : error);
  // Not exit(), which could cut off what is still being printed.
  process.exitCode = 1;
}
