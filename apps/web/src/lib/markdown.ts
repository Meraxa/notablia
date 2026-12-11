import type { Root } from "mdast";
import { fromMarkdown } from "mdast-util-from-markdown";
import { gfmTableFromMarkdown } from "mdast-util-gfm-table";
import { gfmTable } from "micromark-extension-gfm-table";

// A body's Markdown (FEED-8): parsed for the Markdown component, and read as
// text for Search (docs/architecture/search.md).

/** A body's syntax tree, with pipe tables (FEED-8). */
export function parseMarkdown(body: string): Root {
  return fromMarkdown(body, {
    extensions: [gfmTable()],
    mdastExtensions: [gfmTableFromMarkdown()],
  });
}

/**
 * A body's text for search, without what would make wrong words: link and
 * image addresses and reference definitions go, a link keeps its text, an
 * image its description, and emphasis and code marks go, so `**git**hub` is
 * one word. The rest of Markdown's syntax, such as a table's pipes, isn't
 * made of letters or digits, so splitting into words drops it (SEARCH-3).
 * This doesn't parse the body: an index of thousands of items is built when
 * Search opens (search.md, "Storage").
 */
export function markdownText(body: string): string {
  return body
    .replace(/^ {0,3}\[[^\]\n]+\]:[^\n]*$/gm, " ")
    .replace(/!?\[([^\]\n]*)\]\([^)\n]*\)/g, "$1")
    .replace(/!?\[([^\]\n]*)\]\[[^\]\n]*\]/g, "$1")
    .replace(/<[a-z][a-z0-9+.-]*:[^>\s]*>/gi, " ")
    .replace(/[*`]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}
