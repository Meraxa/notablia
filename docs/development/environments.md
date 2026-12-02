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
| Any other branch, and pull requests from it | `preview`, deploys on push and on pull requests | One per git branch, created with all migrations applied and no data | Only the owner (Amplify access control) |
| Your machine | `aws amplifygen3 local run` | Local PostgreSQL, sign-in and Data API in Docker | You |

## What to know

- **A new branch starts empty.** Its database has every migration applied but no users and no data. An account from production doesn't sign in to a preview.
- **Pull requests share their branch's database.** There is no separate backend per pull request.
- **Branch databases stay after a merge.** Remove one with `aws amplifygen3 branch delete --name <branch> --env preview`. The Basic plan allows 10 branches per account.
- **Pull requests from forks never deploy**, because the app has a backend.
- **Preview backends pause** after 7 days without use on the Basic plan. `aws amplifygen3 backend resume` brings one back.
- **Production deploys need the owner's go-ahead** when they are started by hand: `aws amplifygen3 deploy -e production`. Without `-e`, the CLI deploys to `preview`.
- **Auth settings changes need the setup script.** After editing `backend.auth` in `apps/web/amplify.jsonc`, run `scripts/setup-amplify.sh auth`: deployments from git apply only the auth config stored on the environment.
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

## The CDK stack

The resources Amplify doesn't provide (see [Infrastructure](../architecture/infrastructure.md)) have one deployment per account, made from `main` by GitHub Actions.
Pull requests run `cdk synth` and `cdk diff` only.
