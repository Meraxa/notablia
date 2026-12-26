---
type: Explanation
title: Docs site
description: How the docs/ bundle becomes the public docs site at docs.notablia.dev, and the rules the site follows.
status: draft
tags: [architecture, docs, astro, starlight, github-pages]
---

# Docs site

The OKF bundle in `docs/` is published at `docs.notablia.dev`, so users, source authors and agents read the same pages.
[Documentation](../development/documentation.md) describes how the docs are written; this page describes how they are published.

## How it works

- **Astro Starlight** in `apps/docs` builds the site. The project holds no content of its own: it reads `docs/` from the repository root, so the bundle stays plain OKF and the validator keeps checking it.
- **Static output only.** Every page is rendered at build time into its own `index.html`, so the site needs no server code.
- **GitHub Pages** hosts the site at `docs.notablia.dev`, apart from the app on Amplify. A GitHub Actions workflow deploys it from `main`.
- **Search** is Starlight's built-in Pagefind index. It is built with the site and runs in the browser.
- **Diagrams** are Mermaid code blocks, rendered in the browser, so the build needs no headless browser.

**Why GitHub Pages on a subdomain:** the docs deploy on their own, without touching the app's production build, and a docs-only change never starts an Amplify deployment.
On its own origin, the docs site is out of reach of the app's service worker, which would otherwise answer every navigation under `notablia.dev` with the app.
Pages is free for a public repository, and the tim-gross website already runs there.

## Rules

| ID | Rule |
| --- | --- |
| DOCS-1 | Every Markdown file in `docs/` is published. `docs/<path>.md` is served at `/<path>/`, and `docs/<dir>/index.md` at `/<dir>/`. Nothing outside `docs/` is published, except the public skill (DOCS-10). |
| DOCS-2 | A page's title and description come from its frontmatter. An `index.md` without frontmatter takes them from its entry in the parent directory's `index.md`. |
| DOCS-3 | The sidebar follows the `index.md` files. Each `#` section of the root `index.md` is a group, a directory entry becomes a nested group, and entries keep the order their index lists them in. An index with a single section, or a section with a single directory, shows its entries directly, so no group repeats the name of the one above it. |
| DOCS-4 | Relative links to `.md` files and to directories lead to the published page, anchors included. A link or image to a page, file or anchor that doesn't exist fails the build. |
| DOCS-5 | A page with `x-notablia-planned: M<n>`, or `M<n>` with a lowercase letter for a part of a split milestone such as `M4a`, shows a notice above its content saying that it describes a feature that arrives with milestone M\<n\>, with a link to [Milestones](../milestones.md). Its sidebar entry carries a "Planned" badge. |
| DOCS-6 | A page with `status: draft` shows a "Draft" badge next to its title. |
| DOCS-7 | Files in `docs/prototypes/` are served unchanged at `/prototypes/`, files in `docs/feeds/` (the [common feeds](./common-feeds.md), the [sample feed](./feed-format.md#the-sample-feed) among them) unchanged at `/feeds/`, files in `docs/schema/` (the [published feed schema](./feed-format.md#the-published-schema)) unchanged at `/schema/`, and files in every `images/` folder unchanged at their path, such as `docs/guide/getting-started/images/sign-in.png` at `/guide/getting-started/images/sign-in.png`. They are not part of the sidebar; guide pages link to prototypes and show images. |
| DOCS-8 | Mermaid code blocks are shown as diagrams. |
| DOCS-9 | Every page links to its source file on GitHub. |
| DOCS-10 | The build packs the public skill `.agents/skills/notablia-feed/` into `/skills/notablia-feed.zip`, with the folder `notablia-feed/` at the zip's root, as Claude's apps expect ([Hosted sources](./hosted-sources.md#the-notablia-feed-skill), HOST-16). |

**Why DOCS-6:** readers see which pages are still being worked out.
Whether a feature exists is a separate question, which DOCS-5 answers.

**Why DOCS-10 packs a skill from outside `docs/`:** Claude's apps refuse a `SKILL.md` with frontmatter keys other than their own, so the skill can't be a concept of the OKF bundle, which needs `type`, `title` and `status`.
In `.agents/skills/`, agents working in this repository use the same copy that users download.

## Build and deployment

- **Pull requests:** the `check` job builds the docs site, so a broken link (DOCS-4) fails it. It uploads the built site as a workflow artifact for review.
- **Locally:** `pnpm --filter @notablia/docs dev` serves the site with live reload.
- **`main`:** the `Docs` workflow builds the site and deploys it to GitHub Pages with `actions/deploy-pages`. It runs on every push to `main`, so a dependency update reaches the site too.
- **No previews.** GitHub Pages publishes only `main`. Pull requests are reviewed from the artifact or a local build.

## Setup outside files

These settings live outside the repository, like Amplify's (see [Infrastructure](./infrastructure.md)):

- **GitHub Pages:** source "GitHub Actions", custom domain `docs.notablia.dev`, HTTPS enforced. `scripts/setup-github-pages.sh` records them with `gh api` and is safe to run again.
- **DNS:** a `CNAME` record `docs.notablia.dev` → `meraxa.github.io`, set by the owner at the DNS provider of `notablia.dev`.
- **Domain verification:** `notablia.dev` is verified for the `Meraxa` account in GitHub, so no other GitHub Pages site can claim `docs.notablia.dev`.

`.dev` domains only work over HTTPS. GitHub issues the certificate once the `CNAME` record resolves.

## How the rules are checked

- `pnpm test` in `apps/docs` builds the site and checks DOCS-1 to DOCS-10 with Vitest, including that the skill's zip holds `notablia-feed/SKILL.md` and is byte for byte the skill in the repository. The tests name the rule they check.
- Unit tests check the helpers against a small bundle in `apps/docs/test/fixtures/docs`.
- DOCS-4 also runs at the end of every build: a check of the built HTML fails the build when a link or anchor leads nowhere. It checks the HTML rather than the Markdown, so it sees every link as readers click it, including the sidebar's.

## Trade-offs

- **Two hosting platforms.** The app runs on Amplify and the docs on GitHub Pages, with separate deployments and settings.
- **No gated previews of the docs.** A pull request's docs are reviewed from its artifact or locally, not at a URL.
- **Not EU hosting.** GitHub Pages serves from a global CDN, and GitHub sees visitors' IP addresses. The site holds only public docs and no user data. The privacy policy needed before open registration covers it.

## Not chosen

| Option | Why not |
| --- | --- |
| `notablia.dev/docs` on Amplify | Gated previews per pull request, but it changes the production build command, needs an exception in the app's service worker, and relies on unverified directory index handling in Amplify Gen 3. |
| `notablia.dev/docs` forwarded from Amplify to GitHub Pages | Whether Gen 3 deployments apply rewrite rules is unverified, and it combines the downsides of both. |
| VitePress | It reads the bundle as it is with less glue, but it is Vue-based and teaches nothing that the Astro website and the Astro feed integration reuse. |
| An own renderer on unified and remark | Search, navigation and theming would all be built by hand. |
| Moving the docs into `apps/docs/src/content/docs` | The bundle would lose its place at the repository root, where agents and the OKF validator expect it. |
| Rendering Mermaid at build time | It needs a headless browser in the build. |
| `starlight-links-validator` for DOCS-4 | It expects pages in `src/content/docs` and can't resolve pages loaded from `docs/`. |
