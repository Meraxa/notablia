// Item revisions (FEED-6) and version content hashes.
// docs/architecture/feed-format.md, "Revisions" and "Versions and the content hash".

/** The learning content of a concept: what its revision fingerprints. */
export interface ConceptContent {
  kind: string;
  term: string;
  body: string;
}

const FENCE = /^ {0,3}(`{3,}|~{3,})/;

function unifyLines(text: string): string {
  return text.normalize("NFC").replace(/\r\n?/g, "\n");
}

/** Step 2: runs of whitespace become one space, without leading or trailing whitespace. */
export function normalizeTerm(term: string): string {
  return unifyLines(term).replace(/\s+/g, " ").trim();
}

/**
 * Collapses runs of spaces and tabs after the line's indentation, except
 * inside inline code: text between matching runs of backticks on the line.
 */
function collapseLine(line: string): string {
  const indent = /^[ \t]*/.exec(line)?.[0] ?? "";
  const rest = line.slice(indent.length);
  let out = "";
  let i = 0;
  while (i < rest.length) {
    const tick = rest.indexOf("`", i);
    if (tick === -1) {
      out += rest.slice(i).replace(/[ \t]+/g, " ");
      break;
    }
    out += rest.slice(i, tick).replace(/[ \t]+/g, " ");
    let run = tick;
    while (rest[run] === "`") run++;
    const ticks = rest.slice(tick, run);
    const close = findRun(rest, ticks, run);
    if (close === -1) {
      // No closing run: the backticks are plain text.
      out += ticks;
      i = run;
    } else {
      out += rest.slice(tick, close + ticks.length);
      i = close + ticks.length;
    }
  }
  return indent + out;
}

/** The start of the next run of exactly `ticks.length` backticks from `from`, or -1. */
function findRun(text: string, ticks: string, from: number): number {
  let at = text.indexOf(ticks, from);
  while (at !== -1) {
    const before = text[at - 1];
    const after = text[at + ticks.length];
    if (before !== "`" && after !== "`") return at;
    let end = at;
    while (text[end] === "`") end++;
    at = text.indexOf(ticks, end);
  }
  return -1;
}

/** Step 3: normalizes a body without changing what it shows. */
export function normalizeBody(body: string): string {
  let fence: { char: string; length: number } | undefined;
  const lines = unifyLines(body)
    .split("\n")
    .map((raw) => {
      const line = raw.replace(/[ \t]+$/, "");
      const marker = FENCE.exec(line)?.[1];
      if (fence) {
        if (marker?.[0] === fence.char && marker.length >= fence.length && line.trim() === marker) {
          fence = undefined;
        }
        return line;
      }
      if (marker) {
        fence = { char: marker[0] as string, length: marker.length };
        return line;
      }
      return collapseLine(line);
    });
  return lines
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .replace(/^\n+/, "")
    .replace(/\n+$/, "");
}

async function sha256(text: string): Promise<string> {
  const digest = await globalThis.crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

/** The revision of a concept: `sha256:` and the hash of its normalized content (FEED-6). */
export async function revision(item: ConceptContent): Promise<string> {
  const content = [item.kind, normalizeTerm(item.term), normalizeBody(item.body)];
  return `sha256:${await sha256(JSON.stringify(content))}`;
}

/** What a version's content hash covers. */
export interface VersionContent {
  format: number;
  source: { title: string; author?: string; homepage?: string; language: string };
  items: ReadonlyArray<{
    id: string;
    kind: string;
    policy: string;
    revision: string;
    url?: unknown;
  }>;
}

/**
 * The hash that identifies a version: format, source fields, and each item's
 * ID, kind, policy, revision and URL, in feed order. Whitespace and key order
 * in the file don't change it.
 */
export async function contentHash(feed: VersionContent): Promise<string> {
  const { title, author, homepage, language } = feed.source;
  const content = [
    feed.format,
    [title, author ?? null, homepage ?? null, language],
    feed.items.map(({ id, kind, policy, revision, url }) => [
      id,
      kind,
      policy,
      revision,
      typeof url === "string" ? url : null,
    ]),
  ];
  return `sha256:${await sha256(JSON.stringify(content))}`;
}
