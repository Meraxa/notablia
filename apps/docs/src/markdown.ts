// Sätteri Markdown plugin that adapts OKF pages to the site.
// Rules: docs/architecture/docs-site.md
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { MdastPluginEntry } from "satteri";
import { DOCS_DIR, pageTitle, resolveLink } from "./okf";

/**
 * - DOCS-4: relative links to `.md` files and directories lead to the published page.
 * - DOCS-7: relative image paths lead to the published image.
 * - Starlight shows the title above the content, so the page's own first `#`
 *   heading, which repeats the title, is dropped. Further `#` headings, the
 *   sections of an index, become `##`.
 */
export function okfMarkdown(docsDir: string = DOCS_DIR): MdastPluginEntry {
  return ({ fileURL }) => {
    if (!fileURL) return null;
    const relative = path.relative(docsDir, fileURLToPath(fileURL));
    if (relative.startsWith("..") || path.isAbsolute(relative)) return null;
    const docsPath = relative.split(path.sep).join("/");
    const title = pageTitle(docsDir, docsPath);
    let seenFirstHeading = false;

    return {
      name: "notablia-okf",
      link(node, ctx) {
        const url = resolveLink(docsPath, node.url);
        if (url !== undefined) ctx.setField(node, "url", url);
      },
      image(node, ctx) {
        const url = resolveLink(docsPath, node.url);
        if (url !== undefined) ctx.setField(node, "url", url);
      },
      definition(node, ctx) {
        const url = resolveLink(docsPath, node.url);
        if (url !== undefined) ctx.setField(node, "url", url);
      },
      heading(node, ctx) {
        if (node.depth !== 1) return;
        const isFirst = !seenFirstHeading;
        seenFirstHeading = true;
        if (isFirst && ctx.textContent(node).trim() === title) ctx.removeNode(node);
        else ctx.setField(node, "depth", 2);
      },
    };
  };
}
