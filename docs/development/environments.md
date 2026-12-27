---
type: Guide
title: Environments
description: How git branches map to Amplify environments, and how to run the backend locally.
status: stable
tags: [amplify, environments, deployment]
---

# Environments

notablia runs on AWS Amplify Gen 3 in eu-west-1 (Ireland), as described in [Technology stack](../architecture/stack.md).
Amplify deploys straight from git.

| Git | Amplify environment | Backend database | Who can open it |
| --- | --- | --- | --- |
| `main` | `production`, deploys on push | Production | Everyone, at `notablia.dev` |
| Pull requests from any other branch | `preview`, deploys when the pull request is opened and with each push to it | One per git branch, created with all migrations applied and no data | Only the owner (Amplify access control) |
| Your machine | `aws amplifygen3 local run` | Local PostgreSQL, sign-in and Data API in Docker | You |

## What to know

- **A new branch starts empty.** Its database has every migration applied but no users and no data. An account from production doesn't sign in to a preview.
- **Pull requests share their branch's database.** There is no separate backend per pull request.
- **Previews are removed once their branch or pull request is gone.** Amplify keeps two things per preview: its URLs (one per branch and one per pull request, at most 48 in the environment) and, per git branch, a backend branch with its own database (the Basic plan allows 10 per account). The `Preview cleanup` workflow runs `scripts/preview-cleanup.sh` when a branch is deleted, which GitHub does after every merge, every night, and by hand. It sweeps everything that belongs to a deleted git branch or a closed pull request, because a preview build that finishes after its branch was deleted creates them again. `AWS_PROFILE=notablia scripts/preview-cleanup.sh --dry-run` shows what it would remove.
- **A branch without a pull request has no preview.** If Amplify also deployed on push, it would build each push to a pull request twice.
- **Builds have a monthly allowance.** The Basic plan includes 5 vCPU-hours of compute a month, builds included. When they are used up, Amplify refuses every deployment until the 1st of the next month, `deploy --prebuilt` included. GitHub shows only a check that stays queued; the reason stands in CloudTrail, in the `CreateDeployment` events. What was merged meanwhile goes live with the next deployment: a push to `main`, or `aws amplifygen3 deploy -e production` with the owner's go-ahead.
- **Pull requests from forks never deploy**, because the app has a backend.
- **Preview backends pause** after 7 days without use on the Basic plan. `aws amplifygen3 backend resume` brings one back.
- **Production deploys need the owner's go-ahead** when they are started by hand: `aws amplifygen3 deploy -e production`. Without `-e`, the CLI deploys to `preview`.
- **Auth settings changes need the setup script, before the merge.** After editing `backend.auth` or `env.production.backend.auth` in `apps/web/amplify.jsonc`, run `scripts/setup-amplify.sh auth`: deployments from git apply only the auth config stored on the environment. `AUTH_ENVS=preview scripts/setup-amplify.sh auth` stores it on preview only, for example to try a change before production gets it.
- **A stored auth config takes effect with the environment's next deployment**, not at once. A deployment that is already running keeps the config it started with. So when a pull request needs a new auth config on production, store it first and merge second: the merge's deployment then applies both. Stored after the merge, the config waits for the deployment after that, and production runs the new app against the old config in between.
- **Sign-in differs per environment.** Production allows Google only. Preview and the local stack also allow CLI-created password users, for tests. Google sign-in on a preview works only after its backend's redirect URI is added to the `notablia local` Google client. See [Accounts](../architecture/accounts.md).
- **Schema changes reach production only after a checked preview deploy.** A rollback of the website doesn't roll back the database.

## Local backend

The local stack needs Docker and no AWS account. Run the commands in `apps/web`.

```bash
aws amplifygen3 local run                     # starts PostgreSQL, sign-in, the Data API, a console, Mailpit and the app on :5173
aws amplifygen3 local backend user create --email you@example.com   # sign-up is off, so create a user
aws amplifygen3 local migration create --description "create review_events"
aws amplifygen3 local gen-types               # TypeScript types from the schema
aws amplifygen3 local stop                    # stops and keeps the data
```

`local reset` and `local destroy` delete local data.

### The source function locally

Adding a source needs the source function ([Sources](../architecture/sources.md)).
Locally it is a Node server on port 3002, started from the repository root while the local stack runs:

```bash
pnpm --filter @notablia/infra sources:local   # accepts tokens from :3001 and the app on :5173 and :4173
```

It writes to the local Data API as `service_role` with placeholder credentials, which the local stack accepts.
`SOURCES_ALLOW_LOCAL_FEEDS=1` also lets it fetch `http` feeds on `localhost`; the end-to-end tests start it that way to serve their own feeds.

### Google sign-in locally

The local stack reads the Google client secret from `apps/web/.secrets/client_secrets.env`, which git ignores:

```bash
GOOGLE_CLIENT_SECRET=<secret of the notablia local client>
```

The `notablia local` client accepts the redirect URI `http://localhost:3001/auth/callback/google`, so keep the backend on port 3001.
Without the file, `local run` refuses to start (`missing_client_secret`).
A checkout without the real secret, such as an agent's worktree, uses any placeholder value: the stack starts, Google sign-in fails, and password test users still work.

Open the app at the exact address `local run` prints, such as `http://localhost:5173`.
The local backend trusts only that origin.
An editor that forwards the port to another one, as VS Code can on WSL, makes every call to the backend fail with "Failed to fetch".

## The CDK stack

The resources Amplify doesn't provide live in `infra/` (see [Infrastructure](../architecture/infrastructure.md)).

**`NotabliaSources` deploys from CI.** The workflow `.github/workflows/deploy-sources.yml` runs `cdk deploy NotabliaSources` when a push to `main` changes `infra/`, `packages/sources/`, `packages/feed/`, `pnpm-lock.yaml` or the workflow itself, after testing those packages again. It can also be started by hand on `main`.
It runs at the same time as Amplify's deployment of the same push, and production and previews share the function. So:

- **A function change keeps working with the app that is live**, and with the app of every open preview: it adds to the function's requests and answers, and removes nothing they still use.
- **An app change that needs a new function lands in two pull requests**: the function change first, the app change after its deployment.
- **A preview tests the function that is live**, not the function of its branch. A function change is tested by its unit tests and the end-to-end tests, which run it as a local server.

The owner deploys the other stacks from a machine, since they hold the CI roles' own permissions and the budget's alert address:

```bash
cd infra
AWS_PROFILE=notablia pnpm exec cdk diff     # what would change
AWS_PROFILE=notablia pnpm exec cdk deploy   # apply
```

The first deployment into an account and region needs a one-time `cdk bootstrap`.

`NotabliaBudget` and `NotabliaAlarms` exist only when the alert address is set, so that it never lands in the public repository:

```bash
NOTABLIA_ALERT_EMAIL=<address> AWS_PROFILE=notablia pnpm exec cdk deploy NotabliaBudget NotabliaAlarms
```

`NotabliaAlarms` reads the source function's name from an output of `NotabliaSources`, so that stack must be deployed from `main` first.
The first deployment of `NotabliaAlarms` sends an email with a link that confirms the address. No alarm arrives before that.

The app finds the source function through `VITE_SOURCES_URL`, which Vite builds into the app.
After the first deployment of `NotabliaSources`, and whenever its URL changes, store the URL on both environments and deploy the app again:

```bash
scripts/setup-amplify.sh sources   # reads the stack's SourcesUrl output, sets VITE_SOURCES_URL on production and preview
```

A change to the function itself needs only its deployment from CI.

### The MCP server's address

`NotabliaMcp` puts `mcp.notablia.dev` in front of the source function, for `/mcp` and `/upload` ([MCP server](../architecture/mcp-server.md#infrastructure)).
It lives in us-east-1, which needs its own one-time `cdk bootstrap`, and `NotabliaSources` must be deployed from `main` first, because `NotabliaMcp` reads its output.

```bash
cd infra
AWS_PROFILE=notablia pnpm exec cdk bootstrap aws://<account>/us-east-1   # once
AWS_PROFILE=notablia pnpm exec cdk deploy NotabliaMcp --exclusively      # leaves NotabliaSources to CI
```

1. **While the deployment waits**, add the certificate's validation record at the DNS provider of `notablia.dev`. The deployment continues once ACM sees it. This command, in a second terminal, prints the record:

   ```bash
   aws acm describe-certificate --profile notablia --region us-east-1 \
     --certificate-arn "$(aws acm list-certificates --profile notablia --region us-east-1 \
       --query "CertificateSummaryList[?DomainName=='mcp.notablia.dev'].CertificateArn | [0]" --output text)" \
     --query "Certificate.DomainValidationOptions[0].ResourceRecord"
   ```

   Keep the record: ACM renews the certificate with it.
2. **After the deployment**, add the record `mcp.notablia.dev` `CNAME` to the output `McpDistributionDomain`.
3. **Check the address:** `curl -i -d '{}' https://mcp.notablia.dev/mcp` and `curl -i https://mcp.notablia.dev/upload` answer 401 with "Your notablia access token is missing, expired or revoked. …".
4. **Store the address for the app**, then deploy the app again. Previews get the function's own URL with their branch (MCP-9):

   ```bash
   scripts/setup-amplify.sh mcp   # sets VITE_MCP_URL on production and preview
   ```
