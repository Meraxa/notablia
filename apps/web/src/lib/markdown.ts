import type { Nodes, Root } from "mdast";
import { fromMarkdown } from "mdast-util-from-markdown";
import { gfmTableFromMarkdown } from "mdast-util-gfm-table";
import { gfmTable } from "micromark-extension-gfm-table";

// Parsing a body's Markdown (FEED-8), for the Markdown component and for
// Search, which reads its plain text (docs/architecture/search.md).

/** A body's syntax tree, with pipe tables (FEED-8). */
export function parseMarkdown(body: string): Root {
  return fromMarkdown(body, {
    extensions: [gfmTable()],
    mdastExtensions: [gfmTableFromMarkdown()],
  });
}

/** Nodes whose children are separate pieces of text, such as two cells or two paragraphs. */
const SEPARATED = new Set(["root", "blockquote", "list", "listItem", "table", "tableRow"]);

function collect(node: Nodes, out: string[]): void {
  switch (node.type) {
    case "text":
    case "inlineCode":
    case "code":
    case "html":
      out.push(node.value);
      return;
    case "image":
    case "imageReference":
      out.push(node.alt ?? "");
      return;
    case "break":
    case "thematicBreak":
      out.push(" ");
      return;
    case "definition":
      return;
  }
  if (!("children" in node)) return;
  for (const child of node.children) {
    collect(child, out);
    if (SEPARATED.has(node.type)) out.push(" ");
  }
}

/**
 * A body's text without Markdown syntax: `**git**` is `git`, and a table's
 * cells and a list's items are separate words (search.md, "What is searched").
 */
export function markdownText(body: string): string {
  const out: string[] = [];
  collect(parseMarkdown(body), out);
  return out.join("").replace(/\s+/g, " ").trim();
}
