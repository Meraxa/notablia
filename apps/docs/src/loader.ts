// Loads docs/ as Starlight's `docs` collection. Rules: docs/architecture/docs-site.md
import path from "node:path";
import type { Loader } from "astro/loaders";
import { glob } from "astro/loaders";
import { DOCS_DIR, indexPageMeta, pageData } from "./okf";

/**
 * Astro's glob loader pointed at the repository's docs/, with each page's data
 * completed by `pageData` before Starlight's schema checks it.
 */
export function okfLoader(docsDir: string = DOCS_DIR): Loader {
  const inner = glob({ base: docsDir, pattern: "**/*.md" });
  return {
    name: "okf-loader",
    load: (context) => {
      const indexMeta = indexPageMeta(docsDir);
      const parseData: typeof context.parseData = (props) => {
        const docsPath = path
          .relative(docsDir, props.filePath ?? "")
          .split(path.sep)
          .join("/");
        const data = pageData(docsPath, props.data, indexMeta) as typeof props.data;
        return context.parseData({ ...props, data });
      };
      return inner.load({ ...context, parseData });
    },
  };
}
