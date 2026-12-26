---
type: Explanation
title: Technology stack
description: What notablia is built on, why, and the trade-offs that come with it.
status: stable
tags: [architecture, aws, amplify, cdk, postgres]
---

# Technology stack

## Requirements that shape the stack

- **Multi-user from day one:** every record belongs to a user. Open registration comes in a later phase.
- **Little operations work:** one person runs the service, so AWS takes care of servers, patching, HTTPS and scaling.
- **Quality and learning over minimal cost:** a small monthly bill is fine for a managed platform that teaches something.
- **Offline first:** scheduling runs in the app. The backend stores and distributes; it doesn't schedule.
- **EU hosting** keeps GDPR simple.

## Backend and hosting: AWS Amplify Gen 3 in eu-west-1

| Concern | Building block |
| --- | --- |
| Web app hosting | Amplify Hosting, serving the PWA as a static single-page app at `notablia.dev` |
| Accounts and login | Amplify's managed sign-in (Better Auth) with Google as the only sign-in method; in the personal phase only Google accounts on the Google client's test-user list can sign in ([Accounts](./accounts.md)) |
| Per-user data: sources, accepted copies, item revisions, review events | Managed PostgreSQL 17, with grants, row-level security and owner policies in every table's migration |
| Data access from the app | The Data API (PostgREST) through `@aws-amplifygen3/backend-client-js` |
| Schema | SQL files in `migrations/`, never edited once applied |
| Environments | `main` deploys to production; other branches deploy to preview, each with its own database; previews are gated |
| Local development | The whole backend in Docker with `aws amplifygen3 local run` |

**Why:**

- AWS recommends Gen 3 for new web apps.
- PostgreSQL fits the relational data (sources, revisions, accepted copies), allows ad-hoc queries and runs anywhere.
- Row-level security keeps the multi-user rules in one place: the database.
- The local stack works offline and without AWS credentials, so several agents can work in parallel.
- Flat plans with hard spending limits make costs predictable. The personal phase fits the free Basic plan.
- **Google sign-in only:** notablia stores no passwords, so there is no password reset, no email verification and no credential leak to handle. Everyone the app targets has a Google account or can create one. The cost is a dependency on Google; more sign-in providers can be added later without changing the data model. Password accounts exist only as test users outside production ([Accounts](./accounts.md)).

## App: React + Vite PWA

- **React + Vite + TypeScript** in `apps/web`, built as a static single-page app.
- **vite-plugin-pwa** makes it installable and caches the app shell, so it opens offline.
- **`@aws-amplifygen3/backend-client-js`** handles sign-in and data. The backend URL and publishable key are inlined at build time from the variables Amplify sets.
- **Dexie** keeps the user's items, review log and card states in IndexedDB, so learning works offline ([Device data](./device-data.md)).
- **`ts-fsrs`**, wrapped in `@notablia/scheduler`, schedules memorize items on the device ([Scheduling](./scheduling.md)).
- **Vitest** runs the unit tests. **Playwright** runs the end-to-end tests, screenshots of every component and axe accessibility checks.
- **Tailwind CSS v4, shadcn/ui and Lucide** build the UI, styled only with notablia's design tokens, and **Ladle** shows every component. [Design system](./design-system.md) holds the look, the rules and the checks.

**Why:** a static single-page app is the simplest fit for offline first, needs no server code on Amplify, and can later be wrapped with Capacitor for app stores.

**Why Tailwind and shadcn/ui:** Tailwind turns the tokens into the only classes there are, so agents write consistent styles without inventing names. shadcn/ui puts accessible components into the repository, where they are restyled with the tokens and owned like any other code. Both are among the most widely used tools for React, which makes agents' output on them reliable.

## Docs site: Astro Starlight

- **Astro Starlight** in `apps/docs` builds the `docs/` bundle into a static site.
- **GitHub Pages** hosts it at `docs.notablia.dev`, deployed by a GitHub Actions workflow from `main`.
- It reads `docs/` where it is, so the bundle stays plain OKF. [Docs site](./docs-site.md) describes the rules the site follows.

**Why:** Starlight brings search, navigation and theming out of the box.
It is Astro, the framework proposed for the tim-gross website and the integration that publishes `learn.json`, so what the docs site teaches is reused there.
The cost is some glue for OKF's conventions: index pages without frontmatter, `.md` links and the sidebar order.

**Why GitHub Pages:** the docs deploy without touching the app's production build, sit out of reach of the app's service worker, and cost nothing.
The cost is a second hosting platform and no gated previews of the docs per pull request.

## Everything Amplify doesn't provide: AWS CDK in TypeScript

Amplify Gen 3 has no functions, scheduled jobs or file storage.
A CDK stack in the same account and region adds them:

- Lambda functions (Node.js 24) fetch and check feeds, accept uploads and, later, CI notifications. They are thin adapters around the domain packages and call the Data API as `service_role` with requests signed by their IAM role (SigV4), so no key is stored. The first is the source function, which fetches and checks a feed when a user adds a source ([Sources](./sources.md)), checks a user's sources for updates when the app asks, not on a schedule ([Content updates](./content-updates.md)), and serves the MCP server for coding agents over Streamable HTTP, with access tokens, behind CloudFront at `mcp.notablia.dev` ([MCP server](./mcp-server.md)).
- An S3 bucket stores the media files of items, each once under its SHA-256 ([Media](./media.md)). The app gets them only from the source function.
- An IAM role lets GitHub Actions deploy through OIDC, so CI holds no long-lived keys.
- An AWS Budgets alarm watches the cost, and CloudWatch alarms watch the source function ([Infrastructure](./infrastructure.md#alarms)).

**Why CDK:** one language and toolchain across app, packages and infrastructure. It has real constructs for IAM, schedules and budgets, and `cdk diff` shows infrastructure changes in pull requests.

## Rules that keep the backend replaceable

1. **Domain logic stays portable.** The feed schema, the comparison step, the schedulers and the sync protocol are plain TypeScript packages with no AWS imports.
2. **Offline sync is ours.** The app syncs its review log over the Data API with its own protocol. Each event has a unique ID, so writing it twice is harmless. Devices poll for changes.
3. **Only server-side code acts as `service_role`.** It bypasses row-level security. The backend grants it to requests signed with AWS credentials, which never reach the browser.

## Trade-offs

- **Gen 3 is new.** Expect rough edges, gaps in the documentation and changing behavior.
- **Ireland, not Frankfurt.** Gen 3 has no backend in Frankfurt. Ireland is still in the EU.
- **Two deployment paths.** Amplify deploys from git, and the CDK stack from GitHub Actions. Changes that span both need care with ordering.
- **No backend per pull request.** Pull requests share their branch's database. Branch databases stay after a merge and are deleted separately. The Basic plan allows 10 per account.
- **Some settings live outside files.** The git connection, environment settings, variables, secrets, the domain and access control are set by CLI commands. A setup script in the repository records them.
- **No HTTP headers for a static site.** The Content Security Policy goes into a `<meta>` tag ([App shell](./app-shell.md), APP-9). How the CDN caches the service worker still needs checking.

## Not chosen

| Option | Why not |
| --- | --- |
| AWS Amplify Gen 2 | AWS now recommends Gen 3 for new web apps, so Gen 2 risks a forced migration. |
| Plain AWS CDK without Amplify | Login, the data API, hosting and previews would all be built by hand. |
| Node, PostgreSQL and Docker Compose on a virtual server | The owner would carry all operations work, which makes open registration hard. |
| Supabase | Comparable features, but AWS offers the bigger learning opportunity. |
| AWS SAM for functions | Fine for Lambda alone, awkward for IAM roles, budgets and buckets. |
| VitePress for the docs site | Less glue for OKF, but Vue-based, and nothing it teaches carries over to the Astro website. |

## Proposed, not yet settled

The [vision](../vision.md) lists the remaining choices, such as Dexie and ts-fsrs, as proposals.
They move into this document once they are settled.
