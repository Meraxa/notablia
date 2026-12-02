# Contributing

## Setup

1. Install Node 24 or later (`nvm use` reads `.nvmrc`) and pnpm (`npm install -g pnpm`; the version is pinned in `package.json`).
2. Run `pnpm install`. This also installs the git hooks.
3. For backend work, install the AWS CLI v2 (a version with `aws amplifygen3`) and Docker for the local stack.

## Branching

We use trunk-based development with short-lived branches.

```mermaid
gitGraph
    commit id: "main"
    branch feat/flip-exercise
    commit id: "work"
    commit id: "more work"
    checkout main
    merge feat/flip-exercise id: "squash: feat(app): add flip exercise"
```

- `main` is protected: no direct pushes, no force pushes, linear history.
- Branch from `main` and name branches `<type>/<short-description>`, for example `feat/flip-exercise` or `docs/feed-spec`.
- Open a pull request early. It is squash-merged, and its title becomes the commit message on `main`.
- The branch is deleted after the merge.

## Commit messages

Commit messages and pull request titles follow [Conventional Commits](https://www.conventionalcommits.org):

```text
<type>(<optional scope>): <summary>
```

| Type | Use for |
| --- | --- |
| `feat` | A new capability |
| `fix` | A bug fix |
| `docs` | Vision, specs, ADRs and other documentation |
| `refactor` | A code change that neither fixes a bug nor adds a feature |
| `test` | Tests only |
| `build` | Dependencies, package manager, build setup |
| `ci` | GitHub Actions and deployment pipelines |
| `chore` | Maintenance that fits nothing else |

A commitlint hook checks local commits, and CI checks pull request titles.

## Environments

The app runs on AWS Amplify Gen 3 in eu-west-1 (Ireland). Amplify deploys from git:

| Git | Amplify environment | Backend database |
| --- | --- | --- |
| `main` | `production` (deploys on push) | Production |
| Any other branch, and pull requests from it | `preview` (deploys on push and on pull requests) | One per branch, created with all migrations applied and no data |
| Your machine | `aws amplifygen3 local run` | Local Postgres, auth and Data API in Docker |

- Backend branches are not deleted when a git branch is merged or deleted. Remove them with `aws amplifygen3 branch delete --name <branch> --env preview`.
- Pull requests from forks never deploy, because the app has a backend.
- A `staging` environment comes with the invite-only phase.
