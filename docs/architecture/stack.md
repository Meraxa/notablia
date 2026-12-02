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
- **Little operations work:** one person runs the service, so AWS takes care of servers, patching, HTTPS, scaling and backups.
- **Quality and learning over minimal cost:** a small monthly bill is fine for a managed platform that teaches something.
- **Self-hosting:** anyone can deploy their own instance into their own AWS account.
- **Offline first:** scheduling runs in the app. The backend stores and distributes; it doesn't schedule.
- **EU hosting** keeps GDPR simple.

## Backend and hosting: AWS Amplify Gen 3 in eu-west-1

| Concern | Building block |
| --- | --- |
| Web app hosting | Amplify Hosting, serving the PWA as a static single-page app at `notablia.dev` |
| Accounts and login | Amplify's managed sign-in (Better Auth), email and password; sign-up turned off in the personal phase |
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

## App: React + Vite PWA

- **React + Vite + TypeScript** in `apps/web`, built as a static single-page app.
- **vite-plugin-pwa** makes it installable and caches the app shell, so it opens offline.
- **`@aws-amplifygen3/backend-client-js`** handles sign-in and data. The backend URL and publishable key are inlined at build time from the variables Amplify sets.
- **Vitest** runs the unit tests.

**Why:** a static single-page app is the simplest fit for offline first, needs no server code on Amplify, and can later be wrapped with Capacitor for app stores.

## Everything Amplify doesn't provide: AWS CDK in TypeScript

Amplify Gen 3 has no functions, scheduled jobs or file storage.
A CDK stack in the same account and region adds them:

- Lambda functions (Node.js 24) check subscribed feeds on an EventBridge schedule and accept CLI uploads and CI notifications. They are thin adapters around the domain packages and use the Data API's `service_role` key from AWS Secrets Manager.
- An S3 bucket stores feed snapshots, audio and images. It is connected to the app as an Amplify integration.
- An IAM role lets GitHub Actions deploy through OIDC, so CI holds no long-lived keys.
- An AWS Budgets alarm watches the cost.

**Why CDK:** one language and toolchain across app, packages and infrastructure. It has real constructs for IAM, schedules and budgets, and `cdk diff` shows infrastructure changes in pull requests.

## Rules that keep the backend replaceable

1. **Domain logic stays portable.** The feed schema, the comparison step, the schedulers and the sync protocol are plain TypeScript packages with no AWS imports.
2. **Offline sync is ours.** The app syncs its review log over the Data API with its own protocol. Each event has a unique ID, so writing it twice is harmless. Devices poll for changes.
3. **Only server-side code uses the `service_role` key.** It bypasses row-level security and never reaches the browser.

## Trade-offs

- **Gen 3 is new.** Expect rough edges, gaps in the documentation and changing behavior.
- **Ireland, not Frankfurt.** Gen 3 has no backend in Frankfurt. Ireland is still in the EU.
- **Two deployment paths.** Amplify deploys from git, and the CDK stack from GitHub Actions. Changes that span both need care with ordering.
- **No backend per pull request.** Pull requests share their branch's database. Branch databases stay after a merge and are deleted separately. The Basic plan allows 10 per account.
- **Some settings live outside files.** The git connection, environment settings, variables, secrets, the domain and access control are set by CLI commands. A setup script in the repository records them.
- **No HTTP headers for a static site.** The Content Security Policy goes into a `<meta>` tag. How the CDN caches the service worker still needs checking.
- **Self-hosting needs an AWS account** and some AWS knowledge.

## Not chosen

| Option | Why not |
| --- | --- |
| AWS Amplify Gen 2 | AWS now recommends Gen 3 for new web apps, so Gen 2 risks a forced migration. |
| Plain AWS CDK without Amplify | Login, the data API, hosting and previews would all be built by hand. |
| Node, PostgreSQL and Docker Compose on a virtual server | The owner would carry all operations work, which makes open registration hard. |
| Supabase | Comparable features, but AWS offers the bigger learning opportunity. |
| AWS SAM for functions | Fine for Lambda alone, awkward for IAM roles, budgets and buckets. |

## Proposed, not yet settled

The [vision](../vision.md) lists the remaining choices, such as Dexie and ts-fsrs, as proposals.
They move into this document once they are settled.
