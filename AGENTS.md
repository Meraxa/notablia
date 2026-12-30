# AGENTS.md

Instructions for AI coding agents working in this repository.
This file is the single source of truth for every harness (opencode, Claude Code, Codex and others).
Harness-specific files only point here.

## Project

notablia is a learning app for people who learn with an agent: it teaches the courses an agent writes in short lessons, and brings them and Markdown notes from git back at the right time and in the right form.
It is an offline-first PWA with a backend on AWS Amplify Gen 3 (managed Postgres, Better Auth, the Data API) in eu-west-1 (Ireland).

## How we work

- **Docs first.** `docs/` is an OKF v0.3 bundle (see below), published at `docs.notablia.dev`. `docs/vision.md` is the base document, `docs/milestones.md` orders milestones, `docs/guide/` describes what users do and see, and `docs/architecture/` describes behavior rules, data and the stack. Docs describe the desired state in the present tense; code catches up. A behavior change starts with docs the owner reviews. New areas have milestones; adjustments put docs and code in one pull request. See `docs/development/documentation.md`.
- **Trunk-based.** `main` is protected and deploys to production. Work happens on short-lived branches and lands through squash-merged pull requests. See `CONTRIBUTING.md`.
- **Conventional Commits.** Every commit message and every PR title follows `type(scope): summary`, for example `feat(app): add flip exercise`. A commitlint hook and a CI check enforce it.
- **Portable domain logic.** The feed format, comparison, schedulers and sync protocol live in plain TypeScript packages under `packages/` with no AWS imports.

## Repository layout

```text
apps/web/   The PWA (React + Vite); its amplify.jsonc and migrations/ live here
apps/docs/  The docs site (Astro Starlight), built from docs/
infra/      AWS CDK app for what Amplify doesn't provide: GitHub OIDC access, the budget alarm, the source function and its alarms (its Lambda and local adapters in functions/)
scripts/    setup-amplify.sh and setup-github-pages.sh record settings that live outside files; preview-cleanup.sh removes gone previews
packages/   Shared TypeScript packages with no AWS code: feed (format, checks, comparison), scheduler, sources (the source function's logic)
biome/      Biome plugins that enforce the design system's rules
.agents/    Project skills for every harness
```

## Commands

Run from the repository root. Node 24+ and pnpm (version pinned in `package.json`).

```bash
pnpm install      # Install dependencies and git hooks
pnpm check        # Biome, markdownlint, type-check
pnpm test         # Unit tests (Vitest)
pnpm --filter @notablia/web test:stories  # Story screenshots, axe, keyboard (Docker)
pnpm --filter @notablia/web test:e2e      # End-to-end tests against the local stack
pnpm build        # Build every app and package
pnpm lint:fix     # Format and fix with Biome
```

## Rules

- Never commit secrets, `.env*` files or `.secrets/`.
- Never push to `main` directly or rewrite its history.
- Ask the owner before anything that touches production, deletes data or creates billable AWS resources.
- Schema changes are new files in `migrations/`; never edit an applied migration.
- An auth config change (`backend.auth` in `amplify.jsonc`) is stored with `scripts/setup-amplify.sh auth` before the pull request that needs it is merged: it takes effect with the next deployment, not at once.
- Every table gets grants, row-level security and policies in its own migration.
- **Never work around a quality check.** Don't disable, suppress or weaken a lint rule, type check, test, accessibility check, contrast check or screenshot baseline to make a change pass. That includes `biome-ignore`, skipped or loosened tests, and new tokens or baselines that only hide a deviation. If a check seems wrong, stop and ask the owner. Only an exception the owner permits for that case is allowed, with the reason in a comment next to it.
- **UI work follows the design system.** Before building or changing anything users see, load the `ui` skill and read `docs/architecture/design-system.md`. Review UI pull requests with the `ui-review` skill.

## Documentation

`docs/` is an [Open Knowledge Format](https://github.com/open-knowledge-format/open-knowledge-format) v0.3 bundle.
Start at `docs/index.md` and follow the `index.md` files.

- Every document has YAML frontmatter with at least `type`, `title`, `description`, `status` and `tags`.
- A new document goes into its directory's `index.md` as `* [Title](./path) - description`.
- Links use explicit relative paths (`./` or `../`).
- Docs describe only the current state. A decision updates the affected docs, with the reason written there; history lives in git.
- Details: `docs/development/documentation.md`.

## Skills

Project skills live in `.agents/skills/<name>/SKILL.md`, the cross-harness location.
`.claude/skills` links there, so Claude Code finds them too.

- `ui`: building or changing the UI
- `ui-review`: reviewing UI changes against the design system
- `notablia-feed`: writing a `learn.json` for the app; public, published at `docs.notablia.dev/skills/notablia-feed.zip`, and the writing guidance `write-feed` builds on
- `write-feed`: turning an idea into items of a common feed in `docs/feeds/`
For Amplify work, install the official AWS skill once per machine:

```bash
aws agent-toolkit add-skill --skill-name aws-amplify --agent universal --region us-east-1
```
