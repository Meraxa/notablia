---
type: Guideline
title: Documentation
description: How notablia is developed docs first, how the docs are layered, and how the long-term goal becomes milestones.
status: draft
tags: [docs, okf, process, milestones]
---

# Documentation

notablia is developed docs first.
The docs describe the desired state in the present tense, and the code catches up.
The docs are published at `docs.notablia.dev`, so users, source authors and agents read the same pages.

## Layers

| Layer | Answers | Readers | Location |
| --- | --- | --- | --- |
| Vision | Why notablia exists and for whom | everyone | [`vision.md`](../vision.md) |
| Milestones | In which order the product comes true, and what is done | everyone | [`milestones.md`](../milestones.md) |
| User guide | What a user does and sees, task by task | users and source authors | `docs/guide/` |
| Architecture | How it works inside: behavior rules, edge cases, data model, protocols, stack | developers and agents | [`docs/architecture/`](../architecture/) |
| Development | How we work on the code | contributors and agents | [`docs/development/`](./) |

There are no separate specification files.
What a spec would hold is split between two layers:

- **The user guide** describes the visible behavior: the normal path through each task. A new screen has a clickable prototype until it exists and screenshots afterwards.
- **The architecture docs** describe everything a user doesn't see or doesn't need to read: offline behavior, conflicts, errors, limits, scheduling, sync, data model and the feed format.
  Each capability has one architecture page, for example `content-updates.md`.
  Rules on that page that tests must check get a stable ID, such as `UPD-1`, and the tests name the IDs they verify.

A user guide page links to the architecture pages behind it.
User guide pages never mention rule IDs.

## From the long-term goal to milestones

1. **Write the manual's table of contents first.**
   The `index.md` files of `docs/guide/` list every page of the finished user guide, each with a one-line description.
   This table of contents is the long-term goal in detail.
   It is worked out as an interview with the owner and is cheap to change.
2. **Cut the table of contents into milestones.**
   A milestone is a set of guide pages that become true together.
   It is a vertical slice the owner can use, such as "review a sample feed on the phone", never a layer such as "build the backend".
   [`milestones.md`](../milestones.md) lists the milestones in order, with the pages each one delivers.
3. **Work through one milestone at a time for new areas of the product:**
   1. **Interview:** the owner and an agent work out the milestone's guide pages.
   2. **Docs pull request:**
      - the guide pages, written in full
      - a clickable prototype for each new screen
      - the architecture pages with their rules
      - a list of the tasks needed to make the pages true
   3. **Review:** the owner reviews the docs pull request, which then merges. From here the pages are the contract.
   4. **Implementation:** agents implement the tasks in one or more pull requests. Tests name the rule IDs they check.
   5. **Done:** the milestone is done when every page it delivers is true.
      The last pull request replaces prototypes with screenshots, removes the "planned" markers and marks the milestone done in `milestones.md`.

## Adjustments

A milestone adds a new area of the product, with guide pages of its own.
An adjustment improves or extends what exists. If it isn't clear which it is, ask the owner.

The owner and an agent agree on the adjustment in a conversation. It gets no entry in `milestones.md`.
The docs and code go in one pull request: the docs commit comes first, then the code. The owner reviews both there.
Rules still get IDs, and tests name the rules they check.
There is no "planned" marker, because the docs and the feature merge together.

## Planned features on the public site

When a milestone's docs merge before its feature, the public site must say so.

- A guide page for a feature that doesn't exist yet carries `x-notablia-planned: M<n>` in its frontmatter, naming its milestone. A milestone that turns out too big for one round is split into parts named with a letter, such as `M4a` and `M4b`, each a slice the owner can use.
- The docs site shows such pages with a "Planned" notice.
- The milestone's last pull request removes the key.
- A page that explains notablia as a whole, such as [What notablia is](../guide/getting-started/what-is-notablia.md), is true once it describes the product's idea correctly. It loses its key with its milestone, even though features it mentions arrive later; the pages it links to carry their own keys.

## Prototypes

New screens are designed as clickable HTML prototypes with mocked data before they are built.

- A prototype is plain HTML, CSS and JavaScript in `docs/prototypes/<milestone>/`, with no build step, and the docs site serves it as is.
- Mocked data is hard-coded in the prototype. A prototype never calls the backend.
- Guide pages link to the prototype screens they describe.
- Prototypes use the design tokens from `docs/prototypes/tokens.css`, a copy of the app's tokens, and `docs/prototypes/fonts.css` for the content serif, so they show the real colors and type. They don't need the app's final components. See [Design system](../architecture/design-system.md).
- Once the feature exists, screenshots from the end-to-end tests replace the prototype, and the prototype is deleted. `pnpm --filter @notablia/web guide:screenshots` writes them into an `images/` folder next to the guide pages (`apps/web/e2e/guide/`), in a laptop window in Sunrise; it runs only when called, not with the tests.
- The vision prototype in `docs/prototypes/vision/` is the one exception to milestone folders: a rough sketch of the whole app after the last milestone, for discussing the direction. It decides nothing. When a milestone is worked out, its own prototype and guide pages win, and the vision prototype is brought in line or loses the screens they replace.

## Current state only

- The repository holds the current vision, milestones, guide and architecture, nothing older.
- **A decision updates the affected docs.** There are no separate decision records. The reason for a choice is written next to it, and options that were ruled out are listed briefly when they would otherwise come up again.
- **History lives in git.** The pull request that changes a doc explains what changed and why. `git log -- docs/` shows how a doc evolved.
- Every behavior change starts as a docs change, which the owner reviews.

## Format: Open Knowledge Format

`docs/` is a bundle in the [Open Knowledge Format](https://github.com/open-knowledge-format/open-knowledge-format) (OKF), version 0.3.
OKF is plain Markdown with YAML frontmatter, readable by people and navigable by agents.

- **Concepts:** every document is a concept, one Markdown file with frontmatter. Its frontmatter has at least a `type`, plus `title`, `description`, `status` and `tags`.
- **Indexes:** every directory with concepts has an `index.md` without frontmatter. It contains `#` sections listing entries as `* [Title](./path) - description`, with the description copied from the concept's frontmatter. The root `index.md` declares `okf_version: "0.3"`.
- **Links:** standard Markdown links with explicit relative paths (`./` or `../`). No wikilinks.
- **Status:** `draft` while a document is being worked out, `stable` once the owner has agreed to it. Whether a feature exists is not a status; see [Planned features](#planned-features-on-the-public-site). A document that no longer applies is deleted, not deprecated.
- **Extensions:** notablia's own frontmatter keys start with `x-notablia-`, as OKF requires for extensions.
- **Assets:** prototypes and images are non-Markdown files inside the bundle, which OKF allows.
- **Validation:** CI runs the OKF validator on `docs/`.

## Types

| `type` | Used for | Location |
| --- | --- | --- |
| `Vision` | Why and what | `docs/vision.md` |
| `Roadmap` | The ordered milestones and their status | `docs/milestones.md` |
| `Tutorial` | A guided first experience, such as the first session | `docs/guide/` |
| `How-to` | One user task, such as adding a source | `docs/guide/` |
| `Reference` | Facts to look up, such as the feed format or settings | `docs/guide/` |
| `Explanation` | How something works and why: capabilities with their rules, the stack, the infrastructure | `docs/architecture/` |
| `Guide` | How to do something as a contributor | `docs/development/` |
| `Guideline` | Rules to follow | `docs/development/` |

## Changing the docs

- Update every doc the change affects in the same pull request.
- Add new concepts to their directory's `index.md`, and remove deleted ones from it.
- Use the `docs` commit type (see [Commit messages](./commit-messages.md)).
