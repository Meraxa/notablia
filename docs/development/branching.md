---
type: Guideline
title: Branching
description: Trunk-based development with a protected main, short-lived branches and squash-merged pull requests.
status: stable
tags: [git, github, process]
---

# Branching

notablia uses trunk-based development.
`main` is always deployable and deploys to production.

```mermaid
gitGraph
    commit id: "main"
    branch feat/flip-exercise
    commit id: "work"
    commit id: "more work"
    checkout main
    merge feat/flip-exercise id: "squash: feat(app): add flip exercise"
```

## Rules

- **`main` is protected** by a GitHub ruleset: no direct pushes, no force pushes, no deletion, linear history, and every change through a pull request.
- **Branch from `main`** and name the branch `<type>/<short-description>`, using a type from the [commit message types](./commit-messages.md), for example `feat/flip-exercise` or `docs/feed-spec`.
- **Keep branches short-lived.** Open the pull request early and merge within days, not weeks.
- **Squash merge only.** The pull request title becomes the single commit on `main`, so it must be a valid [commit message](./commit-messages.md).
- **Branches are deleted after the merge.** GitHub does this automatically. The branch's preview database is not deleted with it (see [Environments](./environments.md)).
- **Resolve every review thread** before merging.

## Stacked pull requests

Avoid stacking pull requests on each other.
When one pull request needs another, wait for the first to merge, then rebase the second onto `main`.

## Later phases

A `staging` branch and environment come with the invite-only phase, when other users depend on production.
Until then, the preview environment covers testing before production.
