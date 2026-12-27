---
type: Explanation
title: Infrastructure
description: "How notablia's infrastructure is managed: Amplify Gen 3 config and CLI settings, plus a CDK stack."
status: stable
tags: [aws, amplify, cdk, infrastructure]
---

# Infrastructure

notablia runs on AWS Amplify Gen 3 plus an AWS CDK stack, both in eu-west-1 (Ireland). [Technology stack](./stack.md) explains why.
The docs site is the exception: it runs on GitHub Pages, as described in [Docs site](./docs-site.md).

## Three kinds of infrastructure

Amplify Gen 3 is a managed service. Its CLI talks to the Amplify API, not to CloudFormation, so there is no stack to inspect and nothing to bootstrap.

| Kind | Covers | Defined in |
| --- | --- | --- |
| Declarative Amplify config | App name, build, single-page app fallback, sign-in settings, database schema | `amplify.jsonc` and `apps/web/migrations/*.sql`, applied by every deploy |
| Imperative Amplify settings | Creating the app, the git connection, environment branch tracking, the migrations folder, variables and secrets, the domain, access control | `aws amplifygen3` commands, recorded in `scripts/setup-amplify.sh`, which is safe to run again |
| Everything Amplify doesn't provide | GitHub's OIDC provider and the CI roles, the source function, the media bucket, the MCP server's address, the AWS Budgets alarm, the source function's alarms; later more Lambda functions and EventBridge schedules | The AWS CDK app in `infra/` (CloudFormation underneath): `NotabliaSources` deployed from CI on pushes to `main`, the other stacks by the owner with `cdk deploy` ([Environments](../development/environments.md#the-cdk-stack)) |

**Deployments from git don't read `amplify.jsonc`.** They use the settings stored on the app and its environments: build commands, root directory and auth config. `aws amplifygen3 local run` and CLI deploys read the file. So `apps/web/amplify.jsonc` stays the single source, and `scripts/setup-amplify.sh auth` copies its `backend.auth` to each environment after every change. A stored auth config takes effect with the environment's next deployment, so it is stored before the merge that needs it (see [Environments](../development/environments.md)). Root-level keys such as `spa_fallback` have no stored setting yet, so deep links into client-side routes return 404 until a routing solution exists.

**Migrations need a stored setting too.** A deploy from git reads them from the app's migrations folder, which Amplify takes relative to the repository root, not the app's root directory. Its default, `migrations`, doesn't exist in this monorepo, and a deploy that finds no migrations still succeeds. So `scripts/setup-amplify.sh backend` sets it to `apps/web/migrations`. The CLI has no flag for it, so the step calls the API (`infra/scripts/migrations-directory.ts`). After a deploy that brings migrations, `aws amplifygen3 migration list -e production`, run in `apps/web`, shows none pending.

## CDK stacks

| Stack | Contains |
| --- | --- |
| `NotabliaGitHubAccess` | GitHub's OpenID Connect provider and two roles, which only workflows on `main` of this repository can assume. `notablia-github-preview-cleanup` can only list and delete backend branches and preview URLs of the preview environment, and read its deployments. `notablia-github-sources-deploy` deploys `NotabliaSources` ([Environments](../development/environments.md#the-cdk-stack)): it can only assume the deploy, file-publishing and lookup roles of the CDK bootstrap, as the CDK CLI does. |
| `NotabliaBudget` | A monthly AWS Budgets limit of $10. It emails the owner when half of it is spent and when the forecast passes it. It leaves out the yearly domain registration and taxes, which would otherwise alert every December. It warns and stops nothing. The address is passed in at deploy time (`NOTABLIA_ALERT_EMAIL`), because the repository is public. |
| `NotabliaAlarms` | Two CloudWatch alarms on the source function and the SNS topic that emails the owner ([Alarms](#alarms)). It gets the address like `NotabliaBudget`, and reads the function's name from an output of `NotabliaSources` at each deployment, so a function with a new name needs a new deployment of this stack. |
| `NotabliaSources` | The source function (Node.js 24, arm64) with its function URL and its logs (kept for a month), and an IAM role with `amplifygen3:Connect` on the backend branches of the production and preview environments, so its signed requests are `service_role`. Also a media bucket for production and one for preview, which only the function reaches ([Media](./media.md#storage)); production's stays when the stack is deleted. The backends it serves and the app origins it answers are set in `infra/bin/notablia.ts` ([Sources](./sources.md)). Its URL is the output `SourcesUrl`. |
| `NotabliaMcp` | In us-east-1, where CloudFront takes its certificates: the certificate for `mcp.notablia.dev`, validated by DNS, and a CloudFront distribution that forwards `/mcp` and `/upload` with the paths below it to the source function's URL with every header but `Host`, caches nothing, allows only HTTPS and answers other paths with 404 ([MCP server](./mcp-server.md#infrastructure)). Each deployment reads the function URL from an output of `NotabliaSources` (a weak cross-region reference), so a new function URL needs a new deployment of this stack. Its domain is the output `McpDistributionDomain`. The owner adds the `CNAME` records for the certificate's validation and for `mcp.notablia.dev` at the DNS provider of `notablia.dev`, and deploys it with `cdk deploy` ([Environments](../development/environments.md#the-mcp-servers-address)). |

The roles' ARNs are stored in the repository variables `AWS_PREVIEW_CLEANUP_ROLE_ARN` and `AWS_SOURCES_DEPLOY_ROLE_ARN`, so the public workflow files hold no account ID.

The CDK bootstrap's CloudFormation role has administrator access, so the deploy role can deploy whatever CDK code reaches `main`, including changes to other stacks.
The workflow deploys only `NotabliaSources`, and `main` takes only reviewed pull requests, the same boundary as Amplify's production deployments.

Each role trusts tokens whose `sub` claim is `<prefix>:ref:refs/heads/main`.
The repository uses GitHub's immutable subjects, so the prefix holds the owner and repository IDs (`repo:Meraxa@60232880/notablia@1467863961`) instead of their names.
A renamed or transferred repository therefore keeps its access, and a new repository with the old name gets none.
The prefix is set in `infra/bin/notablia.ts` and can be looked up with `gh api repos/Meraxa/notablia/actions/oidc/customization/sub`.

Amplify connects resources it didn't create as integrations (`s3`, `dsql`, `bedrock`, `custom`). The media bucket from the CDK stack is not connected: the app gets its files only from the source function ([Media](./media.md)).

## Alarms

The app tells the user when something fails, but nobody looks at the app while it is closed.
Two alarms email the owner:

| Alarm | Goes off when, within an hour |
| --- | --- |
| Failed requests | the source function answers a request with a 5xx status (`Url5xxCount`), which also covers crashes and timeouts |
| Refused requests | Lambda turns a request away because too many run at once (`Throttles`) |

Each sends one email when it goes off and one when an hour has passed without a failure.
An hour without requests counts as good.
The function's logs, kept for a month, say what happened.

**Why the status, not Lambda's own error count:** the function catches its errors and answers 500, which Lambda counts as a success.

**Why the first failure counts:** with one user, there are few requests, and each failure is worth a look. More users need a higher threshold.

**What they don't see:** a feed that can't be fetched, which the user sees on the source's screen (UPD-23), and an outage of the Amplify backend, which the app reports after a day (SYNC-14).

After the first deployment, AWS emails the owner a link to confirm the address. Without it, no alarm arrives.

Alarms and emails stay within AWS's free tier.

## No database backup

The production database has no backup.
Amplify's Basic plan can't restore a database; point-in-time restore starts with the Pro plan.
If production's data were lost, for example through a faulty migration, this is what brings them back:

- **Progress:** each signed-in device holds every learning event (SYNC-5), and the user can save them as a file from which they can be stored again ([Progress file](./progress-file.md)).
- **Sources:** a feed comes back from its address, an uploaded source from its repository, and any other source without an address only from an export (HOST-11).
- **Sounds and pictures:** the media bucket is separate from the database and stays. A repository uploads what is missing.

So a migration that changes or deletes rows is the moment to download the progress first.

**Why it is accepted:** the owner is the only user, and his devices and files are copies already.
Inviting others (M13) needs a new decision: their progress must not depend on a file they may never have saved.

| Option | Why not now |
| --- | --- |
| Amplify Pro | $20 a month for a week of restores, which the owner's trial doesn't need. Its backups are deleted together with the backend. |
| A copy every night with `pg_dump` into a bucket | A workflow with read access to all of production, for data the devices hold too. |

## Amplify Gen 3 model

```text
Account (plan: Basic $0 / Pro $20 / Pro Plus $45)
└── App "notablia"                      amplify.jsonc
    ├── Environments: production, preview (custom ones on Pro)
    │   ├── branch tracking             main → production, other branches → preview
    │   ├── deployments                 each deploy is a new deployment, which can be promoted or rolled back
    │   ├── variables and secrets       aws amplifygen3 var set NAME [--secret]
    │   ├── domain, access control, firewall (AWS WAF, on by default)
    │   └── integrations                existing S3, DSQL, Bedrock or custom resources
    └── Backend (one per app)
        └── Branches                    one database and user base per git branch
            ├── PostgreSQL 17 (Aurora)  schema from migrations/, applied in order
            ├── Sign-in (Better Auth)   /auth endpoints, configured in amplify.jsonc backend.auth
            └── Data API (PostgREST)    /rest endpoints, protected by row-level security
```

## Security in the database

- The browser gets a publishable key and the user's session.
- Every request runs as one of three PostgreSQL roles: `anon`, `authenticated` or `service_role`.
- A table is only reachable when its migration grants access, enables row-level security and adds policies, such as `owner_id = (select auth.uid())`.
- `service_role` bypasses row-level security. Only server-side code in the CDK stack uses it: the backend grants it to requests signed with the code's IAM role (SigV4), so there is no key to keep.

## What Amplify Gen 3 doesn't provide

- **Functions and scheduled jobs:** provided by the CDK stack.
- **File storage:** the media bucket from the CDK stack ([Media](./media.md)).
- **Realtime and WebSockets:** devices poll for changes.
- **HTTP headers for a static site:** the Content Security Policy goes into a `<meta>` tag ([App shell](./app-shell.md), APP-9).
- **Email beyond sign-in:** none is needed yet.

See [Environments](../development/environments.md) for how branches map to environments and how to run the backend locally.
