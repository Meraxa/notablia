---
type: Vision
title: notablia vision
description: Why notablia exists, what it does, and how content flows from git into the app.
status: draft
tags: [vision, product, roadmap]
---

# notablia vision

Status: draft · Last updated: 2026-12-02

This document describes why notablia exists, what it does, and how it fits together with the content that feeds it.
It is written in the present tense and describes the desired state, not the current one.
It is the base for `MILESTONES.md`, the specs in `docs/specs/`, and the architecture documents in `docs/architecture/`.
Where this document and the code disagree, this document is right until someone changes it on purpose.

## Why

Notes on books, podcasts and technical topics are only worth keeping if they come back.
Today they come back through Anki, and that doesn't fit:

- **One schedule for everything.** Anki treats every note as something to memorize. Book insights don't need recalling on a deadline; they need to come back now and then.
- **The notes are shaped around Anki.** Books and podcasts live in YAML, and cards need hand-inserted GUIDs and HTML-comment directives. Most technical notes never became cards because the overhead was too high.
- **One kind of exercise.** Everything is a front/back card, while different content calls for picking, typing, listening or ordering.
- **It doesn't fit the day.** Learning happens on the phone on the way to work, at the desk and in the evening, a few minutes at a time.

This project also serves as hands-on practice in agentic software development, including requirements engineering, specification and documentation-driven design.

## Vision statement

> Everything worth keeping is written once, as plain Markdown in git.
> It shows up on a website to read, and it comes back in notablia at the right time and in the right form: memorized when it must be recalled, resurfaced when it should be remembered, and practised in ways that fit what it is.

## Goals

1. **One source, two outputs.** Content is written once in git and becomes both a website and learning material.
2. **Different content, different treatment.** Each item has a learning policy and gets exercises that fit its kind.
3. **Adding content is easy.** The author types text or drops in raw material, and automation (agent skills that work in any coding agent, such as opencode or Claude Code) does the wiring.
4. **Learning works everywhere.** It runs in the browser and on Android, with iOS possible later. It works offline and syncs progress across devices.
5. **Content updates are safe and visible.** Every item has revisions, nothing changes behind the user's back, and progress survives edits.
6. **Vocabulary is part of it.** Babbel-style vocabulary practice works for any language pair.
7. **It's built as a product.** It is ready for multiple users, so others can later register on the owner's instance, and anyone can deploy their own instance into their own AWS account.

## Non-goals for now

- Editing learning content inside the app. Git is the only place where content is written.
- App-store releases. The app is an installable web app (PWA); store builds come later if needed.
- Importing Anki review history. Progress starts fresh.
- Social features such as shared progress or leaderboards.
- AI generating exercises while the user is reviewing. AI help happens when content is written or built.
- Open self-registration in the first phase.

## Users and contexts

| Who | What they need | From when |
| --- | --- | --- |
| The owner (Tim) | Learn from their own notes and vocabulary | The start |
| Self-hosters | Run their own instance in their own AWS account | The start (the owner's instance is the first) |
| Invited users | The same, with their own sources | Phase 2 |
| The public | Register themselves | Phase 3 |

The app is used in three situations: on the phone while commuting, for a few minutes at the desk, and in the evening.
So it works offline first, sessions are short, and progress follows the user across devices.

## The big picture

```mermaid
flowchart TD
    subgraph personal["tim-gross repo"]
        content["Content: Markdown + typed frontmatter"] --> build["Website build in CI"]
    end
    build --> website["Website: tim-gross.net"]
    build --> feed["Learning feed: learn.json"]
    vocab["Vocabulary repo"] --> vfeed["Vocabulary feed"]
    private["Private notes repositories"] -->|"upload via CLI"| server
    feed -->|"subscribe by URL"| server["notablia backend on AWS"]
    vfeed -->|"subscribe or upload"| server
    server <-->|"content and review events"| app["notablia app: web, Android, iOS"]
```

Five principles hold the picture together:

1. **Content flows one way.** It goes from git into the app and never back. At most, the app links to the source file so the author can fix a bad item.
2. **The feed format is the contract.** It is a versioned JSON Schema owned by notablia. Sources and app evolve independently as long as the contract holds.
3. **Adapters live at the edge.** Each source converts its own format into the feed format during its build or through the CLI. The backend only accepts valid feeds and never parses Markdown.
4. **Content belongs to the repo, progress belongs to the app.** Stable item IDs connect the two.
5. **Generated, not scraped.** The learning feed is built from the same content as the website, not extracted from rendered pages.

## Core concepts

| Term | Meaning |
| --- | --- |
| Source | A place learning content comes from, owned by a user. The app subscribes to a public feed by URL, or a private source uploads through the CLI. |
| Feed | A versioned snapshot of all items from one source (`learn.json`), checked against the feed schema. |
| Item | The smallest learnable unit, such as a quote, a concept or a vocabulary entry. It has a stable ID, a kind, a policy and a revision. |
| Item kind | What an item is: quote, concept, list, comparison, command or vocab. The kind decides which exercises exist for it. |
| Revision | A fingerprint (hash) of an item's learning-relevant content. It changes only when that content changes meaningfully. |
| Policy | When and why an item is shown: memorize, resurface, reference or off. |
| Exercise | An interaction generated from an item, such as flip, fill-in-the-blank, type, multiple choice, listen, order or match. |
| Skill | The unit progress is tracked against: an item plus a direction or exercise family. Recognizing a word and producing it are two skills. |
| Review event | One answer or rating. It goes into a per-user log that only grows and is never edited. |
| Accepted copy | The version of a source that a user's devices currently use. |
| Pending update | The difference between a source's newest feed and the user's accepted copy, waiting for the user to accept it. |
| Session | A short, time-boxed learning run that mixes items from all policies. |

## Learning policies

| Policy | Purpose | Scheduling | Typical content |
| --- | --- | --- | --- |
| Memorize | Must be recalled | Spaced repetition with FSRS | Definitions, OWASP Top 10, commands, vocabulary |
| Resurface | Should come back now and then | A few random items per day, weighted by time since last seen and "more/less often" feedback; no right or wrong | Book and podcast quotes |
| Reference | Look something up | Never scheduled, only searchable | Cheat sheets |
| Off | Not learning material | Not included in the feed | Hikes, journal entries |

Each content type has a default policy, which can be overridden per page or per item.

## Exercises

Exercises are generated from the item kind and are never written one by one.

| Item kind | Example | Exercises |
| --- | --- | --- |
| Quote | Book or podcast notes | Resurface card; "which book is this from?" with wrong answers taken from other sources; fill in the key phrase; listen to the podcast clip |
| Concept | A `##` section in a notes page | Flip card; type the term; multiple choice |
| List or table | OWASP Top 10 | Put in order; match pairs |
| Comparison | Complex vs. complicated | Match each statement to the right side |
| Command | git, kubectl | Type the command |
| Vocab | Vocabulary repo | Flip in both directions; type the translation; multiple choice; listen and pick; listen and type; fill the gap in an example sentence |

A session is time-boxed, for example "give me 5 minutes".
It mixes memorize items that are due, the day's resurface items, and new items up to a daily limit.

## Content sources

### Personal website (tim-gross)

- A custom-built website replaces Zensical. Astro is the proposed framework.
- Each content type has a schema: hikes, books, podcasts, notes and concepts, journal and miscellaneous. A page that breaks its schema fails the build with a clear error.
- One build produces both the website and `learn.json`.
- Hike pages are pure content. A map component draws GPX tracks and photo locations from the hike's data.
- YAML is retired. Existing content (books, podcasts, hikes, education notes) is migrated to Markdown.
- The website stays on GitHub Pages. Only notablia and its backend run on AWS.
- The website has its own vision (`tim-gross/VISION.md`) and specs in the tim-gross repo. This document only fixes how it feeds notablia.

| Content type | Default policy | One item is |
| --- | --- | --- |
| Books, podcasts | Resurface | One quote |
| Notes, concepts | Memorize | One `##` section |
| Hikes | Off | – |
| Journal, miscellaneous | Off | – |

### Vocabulary

- Vocabulary lives in its own repo and appears only in the app, not on the website.
- The first language pair is English and German, with German as the base language. The model is generic: any pair works, and the base language is a user setting.
- Words are stored as one spreadsheet-friendly table per topic, with word, translation, example sentence and notes. IDs are filled in automatically.
- Words come from three places:
  - existing word lists, which are imported once
  - new single words, sentences (words and phrases are pulled out of them) or topics (a word list is generated for the topic)
  - for new entries, an agent fills in the translation, an example sentence, the part of speech and the article, and the author reviews everything in a pull request
- Pronunciation audio is generated with text-to-speech during the build and shipped with the feed. The device's built-in speech is the fallback.
- Progress is tracked per direction: recognizing a word (English → German) and producing it (German → English) are separate skills.

### Private and future sources

- Private notes repositories build their feed with the same integration, and their CI uploads it through the CLI.
- Future adapters: Obsidian vaults, plain Markdown folders, and an Anki import that helps other users get started.

## Authoring: you type, agents wire

```mermaid
flowchart LR
    inbox["You drop notes, photos, GPX or words into inbox/"] --> skill["An agent skill wires it up"]
    skill --> pr["Pull request: schema checks, preview, changelog"]
    pr --> merge["You review and merge"]
    merge --> live["Website and feeds update"]
```

- Raw material goes into an `inbox/` folder: plain text, photos (HEIC is fine), GPX files, photos of book pages, words or sentences.
- Skills such as `/new-hike`, `/new-book`, `/add-quotes` and `/add-words` turn that material into proper content.
- A skill is a set of instructions plus small scripts. The scripts do exact work, like GPX maths and image conversion. The agent does the judgment work, like titles, captions, translations and splitting text into items.
- IDs are never typed by hand.
- Later, a GitHub Action runs the same skills whenever something lands in `inbox/`, so the author can add material from the phone and get a pull request back.

## Content updates and reconciliation

```mermaid
flowchart TD
    newfeed["New feed version"] --> compare["Compare by item ID and revision"]
    accepted["Your accepted copy"] --> compare
    compare --> popup["Update popup: update now or later"]
    popup --> added["New: fresh progress"]
    popup --> changed["Changed: progress kept, big changes can be reset"]
    popup --> removed["Removed: progress parked"]
    popup --> same["Unchanged: nothing happens"]
```

- **Revisions:** the source's build computes a hash of each item's learning-relevant content. Whitespace and other formatting are normalized first, so reformatting doesn't create a new revision.
- **Detecting updates:** a scheduled function in the backend finds new feed versions by checking each feed's ETag, or finds them immediately when the source's CI notifies it. An upload through the CLI counts as a new version right away.
- **Where the comparison runs:** in the backend, against each user's accepted copy. Accepting an update on one device switches all of the user's devices.
- **The update popup:**
  - It appears when the app opens or returns to the start screen, never during a session.
  - It lists each source with counts of new, changed and removed items.
  - It flags big changes, where the part being tested changed a lot, and offers to reset their progress.
  - It offers "Update now", "Later" and "Show changes".
  - Each source can instead be set to update automatically.
- **Outcomes:**
  - New items start with fresh progress and arrive at the daily limit for new items.
  - Changed items keep their progress.
  - Removed items are parked, not deleted. If an item comes back with the same ID, its progress comes back too.
- **History:** the backend keeps every revision it has seen, storing identical text only once. Review events record which revision the user saw.
- **Safety net in the source's CI:** the shared comparison code also runs in the source's build, against the last published feed. It writes a changelog into each pull request, and fails the build if items disappear while near-identical items appear under new IDs.
- **Format versions:** if a feed uses a newer format than the app understands, the app asks the user to update the app instead of misreading the feed.

## Platforms, hosting and growth

- **Platforms:** the app is an installable web app (PWA) for browser, Android and iOS, and works offline first. A Capacitor wrapper adds app-store builds and native features later.
- **Domain:** the app lives at `notablia.dev`.
- **Backend and hosting:** both run on AWS Amplify Gen 3 in the Ireland region, eu-west-1 (see [Technology stack](./architecture/stack.md)):
  - Amplify Hosting serves the app as a static single-page app.
  - Amplify's managed sign-in (Better Auth) handles accounts and login.
  - Managed PostgreSQL stores per-user data. Row-level security makes sure every user sees only their own rows.
  - The Data API is how the app reads and writes that data.
- **Beyond Amplify:** Amplify has no functions, scheduled jobs or file storage of its own. A separate stack, defined with AWS CDK in TypeScript, adds them in the same account and region:
  - Lambda functions check feeds on a schedule and accept CLI uploads and CI notifications.
  - S3 stores feed snapshots and media and is connected to the app as an Amplify integration.
  - It also holds the IAM role GitHub Actions uses to deploy, and the cost alarm.
- **Sync:** review events form a log that only grows and syncs through the Data API with our own protocol. Devices poll for changes. Sending an event twice is harmless, and merging two devices' logs never conflicts.
- **Environments:**
  - `main` deploys to production.
  - Every other branch and its pull requests deploy to the preview environment, each with its own database.
  - Preview URLs are gated, so only the owner can open them.
  - Each developer or agent runs the whole backend locally in Docker.
- **Self-hosting:** anyone can deploy the same app and CDK stack into their own AWS account. The owner's instance is deployed the same way, so that path is always tested.
- **Portability:** the feed format, the comparison step, the schedulers and the sync protocol are plain TypeScript packages with no AWS code. The data lives in standard PostgreSQL. The backend could be replaced without touching them.
- **Multi-user from day one:** every record belongs to a user, and registration is a setting.
- **Open source:** the code is published under the MIT license.
- **Growth phases:**
  1. Personal: registration is closed and the owner is the only user.
  2. Invite-only: a few invited users.
  3. Open registration: once a privacy policy, an Impressum, data export and deletion, usage limits and cost alarms are in place, plus billing if the app ever charges. AWS takes care of servers, backups, HTTPS and scaling.

## Technology

Rows marked "Decided" are described, with their reasons, in [Technology stack](./architecture/stack.md). All other rows are proposals.

| Area | Choice | Status |
| --- | --- | --- |
| Backend and hosting | AWS Amplify Gen 3 in eu-west-1 (Ireland) | Decided |
| Authentication | Amplify's managed sign-in (Better Auth), email and password | Decided |
| Database and API | Managed PostgreSQL with row-level security; the Data API through `@aws-amplifygen3/backend-client-js`; schema in SQL migrations | Decided |
| App hosting and environments | Amplify Hosting: `main` to production, other branches to preview, previews gated | Decided |
| Functions, schedules, media, CI access, cost alarm | AWS CDK in TypeScript: Lambda, EventBridge Scheduler, S3, a GitHub OIDC role, AWS Budgets | Decided |
| Repo layout | TypeScript monorepo with pnpm workspaces | Decided (in place) |
| Code quality | Biome, markdownlint, typos, Conventional Commits | Decided (in place) |
| App | React + Vite + TypeScript as a PWA (vite-plugin-pwa), with a Capacitor wrapper later | Decided |
| Storage on the device | IndexedDB through Dexie | Proposed |
| Scheduling | `ts-fsrs` plus a custom resurface scheduler, in a shared package | Proposed |
| Feed format | A versioned JSON Schema plus shared TypeScript types, published as a package | Proposed |
| Source tooling | An Astro integration that builds and checks `learn.json` from content collections or folders, plus the `learn` CLI for uploads and ID checks | Proposed |
| Tests | Vitest for unit tests; Playwright for end-to-end tests later | Decided |
| Text-to-speech | Amazon Polly, run in the source's build | Proposed |
| Website | Astro, in the tim-gross repo | Proposed |

## How we work: documentation-driven design

The docs describe the desired state of the app, and the code's job is to catch up with them.

| Document | Role | Changes |
| --- | --- | --- |
| `docs/vision.md` | Why and what | Rarely |
| `MILESTONES.md` | Ordered outcomes, each listing the specs it delivers; the only place that tracks status | Each milestone |
| `docs/glossary.md` | Shared vocabulary, starting from the core concepts above | When a term changes |
| `docs/specs/*.md` | One spec per capability, describing desired behavior in the present tense, with stable requirement IDs and acceptance criteria | Before any behavior changes |
| `docs/architecture/` | The current stack and infrastructure, with the reasons behind them | When a structural decision is made |

Ground rules:

- Every change starts as a documentation change, which the owner reviews. Implementation, mostly by agents, follows the reviewed doc.
- Requirements use EARS-style sentences with stable IDs, for example: "`UPD-001`: When a new version of a subscribed feed is available, the app shows the update popup the next time the start screen opens."
- Specs contain no status and no TODOs. Progress is tracked in `MILESTONES.md`.
- Tests name the requirement IDs they verify, so any gap between docs and code is visible.

## Proposed milestones

This is a rough order; `MILESTONES.md` refines it.
The app comes first. Until the website publishes a real feed, the app works against a hand-written sample feed that follows the feed format spec.

| Milestone | Outcome |
| --- | --- |
| M0 – Foundation | Vision, glossary, feed format spec, the architecture overview, and repository tooling |
| M1 – App core | A single-user offline PWA that reads a feed directly, with memorize and resurface policies and flip and type exercises |
| M2 – Backend, sync and updates | The Amplify backend (accounts, data), the CDK stack (feed checks, uploads, media), accepted copies, the update popup, multi-device sync, and the owner's deployment at `notablia.dev` with a cost alarm |
| M3 – Website and feed | The Astro site with migrated content, authoring skills, and a published `learn.json` |
| M4 – Vocabulary | The vocab item kind, the vocabulary repo, `/add-words`, progress per direction, listening exercises and text-to-speech |
| M5 – More exercises and sources | Fill-in-the-blank, multiple choice, ordering, podcast audio clips, and private source uploads |
| M6 – Invite-only | Invitations, account management, data export and deletion |
| M7 – Open registration | Legal pages, storage limits, monitoring, and a decision on billing |

## Open questions

1. **Target users beyond the owner:** people who keep Markdown notes in git, or general learners? *Leaning:* Markdown-in-git people first.
2. **Business model:** free, or billing before phase 3? The code is MIT-licensed either way.
3. **Existing vocabulary lists:** their format is adjusted when the vocabulary milestone starts.
4. **Markdown conventions:** the exact syntax for quotes, item IDs and policy overrides. This belongs in the content format spec.
5. **Text-to-speech:** Amazon Polly is the natural candidate. Its German and English voice quality still needs checking.
6. **Data model:** the PostgreSQL tables for sources, revisions, accepted copies and review events. It grows with the specs and is described in `docs/architecture/` once it settles.
