---
type: Guideline
title: Documentation
description: How these docs are organized as an OKF bundle, and how decisions update the docs.
status: stable
tags: [docs, okf, process]
---

# Documentation

notablia is developed docs first.
The docs describe the current state and the desired state in the present tense, and the code catches up.
See "How we work" in the [vision](../vision.md) for the full set of rules.

## Current state only

- The repository holds the current vision, specs and architecture, nothing older.
- **A decision updates the affected docs.** There are no separate decision records. The reason for a choice is written next to it, and options that were ruled out are listed briefly when they would otherwise come up again.
- **History lives in git.** The pull request that changes a doc explains what changed and why. `git log -- docs/` shows how a doc evolved.
- Every behavior change starts as a docs change, which the owner reviews.

## Format: Open Knowledge Format

`docs/` is a bundle in the [Open Knowledge Format](https://github.com/open-knowledge-format/open-knowledge-format) (OKF), version 0.3.
OKF is plain Markdown with YAML frontmatter, readable by people and navigable by agents.

- **Concepts:** every document is a concept, one Markdown file with frontmatter. Its frontmatter has at least a `type`, plus `title`, `description`, `status` and `tags`.
- **Indexes:** every directory has an `index.md` without frontmatter. It contains `#` sections listing entries as `* [Title](./path) - description`, with the description copied from the concept's frontmatter. The root `index.md` declares `okf_version: "0.3"`.
- **Links:** standard Markdown links with explicit relative paths (`./` or `../`). No wikilinks.
- **Status:** `draft` while a document is being worked out, `stable` once it is agreed. A document that no longer applies is deleted, not deprecated.
- **Validation:** CI runs the OKF validator on `docs/`.

## Types

| `type` | Used for | Location |
| --- | --- | --- |
| `Vision` | Why and what | `docs/vision.md` |
| `Specification` | One capability, with requirement IDs and acceptance criteria | `docs/specs/` |
| `Explanation` | How something works and why, such as the stack and infrastructure | `docs/architecture/` and next to the topic |
| `Guide` | How to do something | `docs/development/` |
| `Guideline` | Rules to follow | `docs/development/` |

## Changing the docs

- Update every doc the change affects in the same pull request.
- Add new concepts to their directory's `index.md`, and remove deleted ones from it.
- Use the `docs` commit type (see [Commit messages](./commit-messages.md)).
