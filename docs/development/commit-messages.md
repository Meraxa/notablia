---
type: Guideline
title: Commit messages
description: Conventional Commits for every commit and pull request title, with the allowed types.
status: stable
tags: [git, conventional-commits, process]
---

# Commit messages

Every commit message and every pull request title follows [Conventional Commits](https://www.conventionalcommits.org).
Pull requests are squash-merged, so the pull request title becomes the commit message on `main`.

## Format

```text
<type>(<optional scope>)<optional !>: <summary>

<optional body>

<optional footer>
```

- **Summary:** imperative mood, lower case, no period at the end, for example `add flip exercise`.
- **Scope:** the part of the repository the change touches, for example `app`, `feed-schema`, `infra` or `docs`.
- **Body:** explains why the change was made, when the summary doesn't say it.
- **Breaking changes:** add `!` after the type or scope, and describe the break in a `BREAKING CHANGE:` footer.

## Types

| Type | Use for | SemVer |
| --- | --- | --- |
| `feat` | A new user-facing feature | MINOR |
| `fix` | A bug fix | PATCH |
| `docs` | Documentation-only changes | – |
| `style` | Formatting changes that don't alter code meaning (whitespace, semicolons) | – |
| `refactor` | Code restructuring that neither fixes a bug nor adds a feature | – |
| `perf` | Performance improvements | PATCH |
| `test` | Adding or updating tests | – |
| `build` | Build system and dependency changes | – |
| `ci` | CI/CD configuration changes | – |
| `chore` | Routine maintenance that fits no other type | – |

A breaking change of any type correlates with MAJOR.

## Examples

```text
feat(app): add flip exercise
fix(scheduler): keep the due date when an item's revision changes
docs(architecture): describe the PostgreSQL data model
build(deps): update vite to 8.1
ci: deploy the CDK stack from main
feat(feed-schema)!: rename item.kind to item.type

BREAKING CHANGE: feeds must use `type` instead of `kind`.
```

## Enforcement

- A commitlint hook checks every local commit message. It is installed by `pnpm install`.
- A CI check validates every pull request title.
- Dependabot uses the `build(deps)` and `ci(deps)` prefixes.
