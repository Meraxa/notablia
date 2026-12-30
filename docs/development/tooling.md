---
type: Guide
title: Tooling
description: The pnpm workspace, linters, git hooks, CI and the harness-independent agent setup.
status: stable
tags: [tooling, ci, agents]
---

# Tooling

## Workspace

- **Node.js 24 or later**, pinned in `.nvmrc`.
- **pnpm workspaces:** deployable apps in `apps/`, shared packages in `packages/`. The pnpm version is pinned in `package.json`.
- **TypeScript:** every package extends `tsconfig.base.json` (strict mode).
- **Dependency install scripts** run only for packages listed with `true` under `allowBuilds` in `pnpm-workspace.yaml`.

```bash
pnpm install    # dependencies and git hooks
pnpm check      # Biome, markdownlint and type-check
pnpm test       # unit tests (Vitest)
pnpm build      # build every app and package
pnpm lint:fix   # format and fix with Biome
pnpm --filter @notablia/docs dev   # the docs site with live reload
pnpm --filter @notablia/web ladle  # the component catalogue
pnpm tokens:sync                   # copy the design tokens to docs/prototypes/
pnpm --filter @notablia/web test:stories         # screenshot, axe and keyboard checks of every story
pnpm --filter @notablia/web test:stories:update  # the same, writing new screenshot baselines
pnpm --filter @notablia/web test:e2e             # end-to-end tests against the local stack
pnpm --filter @notablia/web measure:speed        # how long the user waits with thousands of words
```

The story checks run in the Playwright container `mcr.microsoft.com/playwright:v1.66.1-noble` (Docker), the same one CI uses, because font rendering differs between machines. Its version matches the pinned `@playwright/test`; update both together.

The end-to-end tests start `aws amplifygen3 local run` and the local source function, or reuse running ones, and need `.secrets/client_secrets.env` (see [Environments](./environments.md)) and Playwright's Chromium once per machine: `pnpm --filter @notablia/web exec playwright install chromium`.
Before the tests, `e2e/global-setup.ts` creates the test users, each with a new random password: `e2e@example.com`, shared by tests that look only at their own data, and one user each for the tests whose screens show everything an account has, such as a first run.

They run in three Playwright projects:

- `stack`: the dev server on :5173 against the local stack.
- `build`: a production build on :4173 with a made-up backend, whose requests the tests answer, for the service worker, installing and updating ([App shell](../architecture/app-shell.md)).
- `stack-build`: a production build on :4174 against the local stack, for learning offline with real data. The local backend answers only the dev server's origin, so this build reaches the backend and the source function at `/backend` and `/sources` on its own origin, which `vite preview` passes on (`e2e/stack-build/vite.config.ts`). A test user signs in on the dev server, and the build gets that session.

The tests serve their feeds themselves, the common feeds too: the app's previews of a common feed's address go to a copy of its `docs/feeds/<slug>/learn.json` that the test serves.

## Code quality

| Tool | Checks | Where |
| --- | --- | --- |
| Biome | Lint and format TypeScript, JavaScript, JSON and CSS. GritQL plugins in `biome/plugins/` enforce the [design system](../architecture/design-system.md)'s styling rules | Pre-commit hook, CI |
| markdownlint | Markdown style. Biome stays off Markdown so the two don't conflict | Pre-commit hook, CI |
| typos | Spelling | CI |
| Vitest | Unit tests, the token tests (every role in both themes, contrast, the prototype copy) and that every component has a story | CI |
| Playwright | Screenshots of every Ladle story in both themes at 1,280 pixels, axe, keyboard, target size, narrow window and reduced-motion checks; end-to-end tests against the local stack and production builds | CI |
| OKF validator | The `docs/` bundle follows OKF v0.3 | CI |
| commitlint | [Commit messages](./commit-messages.md) | `commit-msg` hook |
| PR title check | Pull request titles follow the commit message rules | CI |

Git hooks are managed by lefthook (`lefthook.yml`) and installed by `pnpm install`.

`measure:speed` prints how long the app takes with the amounts of DEV-16, next to the limits ([Device data](../architecture/device-data.md#speed)). `speed.spec.ts` measures the app as a whole, `browse.spec.ts` the panel of a source and its list. It needs neither the local stack nor Docker, takes about five minutes, and isn't part of CI. Compare results only from the same machine, with nothing else running.

To compare with another version of the app, build that version with the same made-up backend: `AMPLIFY_BACKEND_URL=https://backend.test AMPLIFY_BACKEND_PUBLISHABLE_KEY=hpk_v1.speed pnpm --filter @notablia/web exec vite build --outDir /tmp/notablia-other`. Then name its folder in `SPEED_BUILD`, such as `SPEED_BUILD=/tmp/notablia-other pnpm --filter @notablia/web measure:speed`. `speed.spec.ts` then measures both builds one after the other. `browse.spec.ts` opens the panel in both by turns; the first rows and the letters are measured only in this build.

## CI

GitHub Actions runs on every pull request and on pushes to `main`:

- `check`: Biome, markdownlint, type-check, unit tests, the build, typos and the OKF validator. On pull requests it uploads the built docs site as the `docs-site` artifact.
- `stories`: builds the Ladle catalogue and runs the Playwright story checks in the Playwright container, in three shards. On failure each shard uploads its report as a `stories-report-<shard>` artifact.
- `e2e`: starts the local stack in a step of its own, then runs the end-to-end tests against it. The tests don't start the stack themselves there: the dev server that `local run` starts outlives it, and the step would never end. CI doesn't sign in with Google, so a placeholder stands in for the client secret. On failure the job prints the stack's output and uploads the report as the `e2e-report` artifact.
- `semantic-title`: the pull request title.
- `Preview cleanup`: removes the preview URLs and databases of deleted branches and closed pull requests, after each branch deletion and every night (see [Environments](./environments.md)).
- `Docs`: deploys the docs site to GitHub Pages on every push to `main` (see [Docs site](../architecture/docs-site.md)).
- `Deploy the source function`: deploys `NotabliaSources` when a push to `main` changes it (see [Environments](./environments.md#the-cdk-stack)).

Every action is pinned to a full commit SHA, with its version in a comment, such as `actions/checkout@3d3c42e… # v7.0.1`.
A tag can be moved to other code, and the workflows that deploy and clean up previews hold AWS roles through OpenID Connect; a SHA always names the code that was reviewed.
Dependabot proposes weekly updates for npm packages and GitHub Actions, and updates the SHA and its comment together.

## Agents

The setup works with any coding agent harness, such as opencode, Claude Code or Codex:

- **`AGENTS.md`** at the repository root is the single source of instructions. opencode and Codex read it directly. `CLAUDE.md` only imports it.
- **Project skills** live in `.agents/skills/<name>/SKILL.md`, the cross-harness location. `.claude/skills` is a symbolic link to it for Claude Code. `ui` and `ui-review` carry the [design system](../architecture/design-system.md) into UI work.
- **No workarounds:** `AGENTS.md` forbids disabling, suppressing or weakening a check without the owner's permission for that case.
- **The AWS Amplify skill** installs once per machine:

  ```bash
  aws agent-toolkit add-skill --skill-name aws-amplify --agent universal --region us-east-1
  ```

- **Docs are an OKF bundle**, so agents can navigate them through the `index.md` files and the frontmatter (see [Documentation](./documentation.md)).
