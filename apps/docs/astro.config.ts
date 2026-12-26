// The docs site at docs.notablia.dev: docs/architecture/docs-site.md
import { satteri } from "@astrojs/markdown-satteri";
import starlight from "@astrojs/starlight";
import { defineConfig } from "astro/config";
import mermaid from "astro-mermaid";
import { linkCheck } from "./src/link-check";
import { okfMarkdown } from "./src/markdown";
import { buildSidebar, REPO_URL } from "./src/okf";
import { prototypes } from "./src/prototypes";
import { skill } from "./src/skill";

export default defineConfig({
  site: "https://docs.notablia.dev",
  trailingSlash: "always",
  markdown: { processor: satteri({ mdastPlugins: [okfMarkdown()] }) },
  integrations: [
    // astro-mermaid must come before Starlight (DOCS-8).
    mermaid({ autoTheme: true }),
    starlight({
      title: "notablia docs",
      social: [{ icon: "github", label: "GitHub", href: REPO_URL }],
      sidebar: buildSidebar(),
      components: { PageTitle: "./src/components/PageTitle.astro" },
    }),
    prototypes(),
    skill(),
    // DOCS-4: runs after the prototypes and the skill are copied, so links to them are checked too.
    linkCheck(),
  ],
});
