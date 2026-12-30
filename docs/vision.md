---
type: Vision
title: notablia vision
description: Why notablia exists, who it is for, what it does, and how content flows from git and agents into the app.
status: draft
tags: [vision, product, roadmap]
---

# notablia vision

Status: draft · Last updated: 2026-12-18

This document describes why notablia exists, what it does, and how it fits together with the content that feeds it.
It is written in the present tense and describes the desired state, not the current one.
It is the base for the [milestones](./milestones.md), the user guide in `docs/guide/`, and the architecture documents in `docs/architecture/`.
Where this document and the code disagree, this document is right until someone changes it on purpose.

## Why

Notes on books, podcasts and technical topics are only worth keeping if they come back.
Today they come back through Anki, and that doesn't fit:

- **One schedule for everything.** Anki treats every note as something to memorize. Book insights don't need recalling on a deadline; they need to come back now and then.
- **The notes are shaped around Anki.** Books and podcasts live in YAML, and cards need hand-inserted GUIDs and HTML-comment directives. Most technical notes never became cards because the overhead was too high.
- **One kind of exercise.** Everything is a front/back card, while different content calls for picking, typing, listening or ordering.
- **It doesn't fit the day.** Learning happens in between, at the desk and in the evening, a few minutes at a time.

Learning something new has the same problem one step earlier.
A painting in a museum, a tool at work or a period of history catches your interest, and an agent such as Claude can research it in minutes.
But what it writes stays in a chat and is gone a week later.
Language apps such as Babbel show what is missing: short lessons that teach a few things each, and spaced repetition that brings back what they taught.
There is no such place for any topic you choose, filled by the agent you already use.

This project also serves as hands-on practice in agentic software development, including requirements engineering, specification and documentation-driven design.

## Vision statement

> Everything worth keeping is written once: as plain Markdown in git, or by your agent, which turns a topic you want to learn into a course.
> notablia teaches it in short lessons and brings it back at the right time and in the right form: memorized when it must be recalled, resurfaced when it should be remembered, and practised in ways that fit what it is.
> Notes in git also show up on a website to read.

## Goals

1. **One source, two outputs.** Content is written once in git and becomes both a website and learning material.
2. **Different content, different treatment.** Each item has a learning policy and gets exercises that fit its kind.
3. **Adding content is easy.** The author types text or drops in raw material, and automation (agent skills that work in any coding agent, such as opencode or Claude Code) does the wiring. Without a repository at hand, an agent writes items straight into notablia through its MCP server, or hands the user a file to add in the app.
4. **Any topic becomes a course.** The user asks their agent for a topic, the agent researches it and writes a course: short lessons in order, each teaching a few items that then join spaced repetition. The user reviews the course before it reaches their sessions. notablia keeps the course, the progress and the schedule; the agent does the writing.
5. **Learning becomes a habit.** Progress through each course and statistics show how far the user has come. Later, a daily streak, a daily goal, points and badges give a reason to come back every day.
6. **Room for new kinds of content.** New kinds of items, exercises, images and sounds are added without reworking what exists ([Item kinds](./architecture/item-kinds.md), [Media](./architecture/media.md)).
7. **Learning works everywhere.** It runs in the browser, on the laptop first, with phones possible later. It works offline and syncs progress across devices.
8. **Content updates are safe and visible.** Every item has revisions, nothing changes behind the user's back, and progress survives edits.
9. **Vocabulary is part of it.** Babbel-style vocabulary practice works for any language pair.
10. **It's built as a product.** It is ready for multiple users, so others can later register on the owner's instance.

## Non-goals for now

- Editing learning content inside the app. Content is written in git, or by an agent through notablia's MCP server or as a file.
- App-store releases. The app is an installable web app (PWA); store builds come later if needed.
- Importing Anki review history. Progress starts fresh.
- Social features such as shared progress or leaderboards. What keeps people to a routine, and whether some healthy competition helps, is still to be investigated (see [Open questions](#open-questions)).
- AI generating exercises while the user is reviewing. AI help happens when content is written or built.
- AI inside notablia. Courses and items are written by the user's own agent, so notablia runs no AI model and pays no AI costs.
- Open self-registration in the first phase.
- Self-hosting. The code is open source, but deploying your own instance is neither documented nor supported. The owner's instance is the only one.

## Users and contexts

| Who | What they need | From when |
| --- | --- | --- |
| The owner (Tim) | Learn from their own notes and vocabulary, and new topics as courses | The start |
| Invited users | The same, with their own sources and agents | Phase 2 |
| The public | Register themselves | Phase 3 |

notablia is for people who learn with an agent: whatever their agent or their git repository prepares, notablia teaches and brings back.
People who keep their notes as Markdown in git are one part of them; others never touch a repository and get their courses from Claude on their phone.

The app is used in three situations: for a few minutes at the desk, in the evening, and on the spot, when something catches the user's interest and they ask their agent for a course.
So it works offline first, sessions and lessons are short, and progress follows the user across devices.

**Why agents:** an agent can research and write learning material on any topic, so the material no longer has to come from the user's own notes.
notablia does what the agent can't: it teaches, schedules, keeps the progress, and works offline.

## The big picture

```mermaid
flowchart TD
    subgraph personal["tim-gross repo"]
        content["Content: Markdown + typed frontmatter"] --> build["Website build in CI"]
    end
    build --> website["Website: tim-gross.net"]
    build --> feed["Learning feed: learn.json"]
    vocab["Vocabulary repo"] --> vfeed["Vocabulary feed"]
    private["Private notes repositories"] -->|"upload"| server
    agent["Agent: Claude Code, opencode, Codex"] -->|"write hosted sources and courses via MCP"| server
    phone["Agent without MCP, such as Claude on the phone"] -->|"learn.json file, added in the app"| server
    common["notablia repo: common feeds"] -->|"add from the catalog"| server
    feed -->|"subscribe by URL"| server["notablia backend on AWS"]
    vfeed -->|"subscribe or upload"| server
    server <-->|"content and review events"| app["notablia app: web"]
```

Five principles hold the picture together:

1. **Content flows one way.** It goes from where it is written, a git repository or a hosted source, into the app and never back. The app doesn't edit content; at most, it links to the source file so the author can fix a bad item.
2. **The feed format is the contract.** It is a versioned JSON Schema owned by notablia. Sources and app evolve independently as long as the contract holds.
3. **Adapters live at the edge.** Each source converts its own format into the feed format during its build, or in the agent that writes a hosted source. Media are prepared there too. The backend only accepts items in the feed format and never parses Markdown or converts media.
4. **Content belongs to its source, progress belongs to the app.** Stable item IDs connect the two.
5. **Generated, not scraped.** The learning feed is built from the same content as the website, not extracted from rendered pages.

## Core concepts

| Term | Meaning |
| --- | --- |
| Source | A place learning content comes from. The app subscribes to a public feed by URL, such as a common feed, a private repository uploads its own, an agent writes a hosted source through notablia's MCP server, or the user adds a file an agent wrote. |
| Course | A source with lessons. Its lessons come one after another, in the source's order, and teach the source's items. |
| Common feed | A public feed that notablia itself publishes for anyone, written in git in the notablia repository. Users add one from a catalog in the app. |
| Hosted source | A source whose feed notablia keeps itself, written by agents through the MCP server or added from a file, instead of built from a repository. It is stored like every other feed and can be exported as `learn.json`. |
| Feed | A versioned snapshot of all items from one source (`learn.json`), checked against the feed schema. |
| Item | The smallest learnable unit, such as a quote, a concept or a vocabulary entry. It has a stable ID, a kind, a policy and a revision. |
| Item kind | What an item is: lesson, quote, concept, list, comparison, command, diagram or vocab. The kind decides what the item holds and which exercises exist for it, and is defined once for all of notablia. |
| Lesson | An item of a course that is read once, in a few minutes: text, with practice of the source's items along the way. Finishing it hands those items to spaced repetition. |
| Unit | Consecutive lessons of a course under one title, such as "Life" or "Works". |
| Media | An image or a sound an item carries. notablia copies each file into its own storage and keeps it on the device. |
| Revision | A fingerprint (hash) of an item's learning-relevant content. It changes only when that content changes meaningfully. |
| Policy | When and why an item is shown: study, memorize, resurface, reference or off. |
| Exercise | An interaction generated from an item, such as flip, fill-in-the-blank, type, multiple choice, listen, order or match. |
| Skill | The unit progress is tracked against: an item plus a direction or exercise family. Understanding a word and producing it are two skills. |
| Review event | One answer or rating. It goes into a per-user log that only grows and is never edited. |
| Accepted copy | The version of a source that a user's devices currently use. |
| Pending update | The difference between a source's newest feed and the user's accepted copy, waiting for the user to accept it. |
| Session | A short round of cards, 20 by default, from all sources or just one. It mixes memorize and resurface items. Reference items never come up in one, and lessons are started on their own. |
| Statistics | What shows the user how learning is going: how much they remembered, what they learned, what is coming up, and how far they are in each source. |
| Rewards | What gives the user a reason to come back every day: a daily streak, a daily goal, points and badges. |

## Learning policies

| Policy | Purpose | Scheduling | Typical content |
| --- | --- | --- | --- |
| Study | Must be worked through once, in order | The next lesson waits on the home page; a finished lesson can be read again | Lessons |
| Memorize | Must be recalled | Spaced repetition with FSRS | Definitions, OWASP Top 10, commands, vocabulary |
| Resurface | Should come back now and then | A few random items per day, weighted by time since last seen and "more/less often" feedback; no right or wrong | Book and podcast quotes |
| Reference | Look something up | Never scheduled; found in Search or in its source | Cheat sheets |
| Off | Not learning material | Not included in the feed | Hikes, journal entries |

Each content type has a default policy, which can be overridden per page or per item.

## Exercises

Exercises are generated from the item kind and are never written one by one.
Words, concepts and lessons can show pictures, and words and quotes can have sounds ([Media](./architecture/media.md)).

| Item kind | Example | Exercises |
| --- | --- | --- |
| Quote | Book or podcast notes (each with its own guide page) | Resurface card; "which book is this from?" with wrong answers taken from other sources; fill in the key phrase; listen to the podcast clip |
| Concept | A `##` section in a notes page | Flip card; type the term |
| List or table | OWASP Top 10 | Flip card; put in order; match each detail to its entry |
| Comparison | Complex vs. complicated | Flip card; match each statement to its side |
| Command | git, kubectl | Flip card; type the command |
| Diagram | A handshake, the way of a request | Flip card; put hidden labels back in their places ([Diagrams](./architecture/diagrams.md)) |
| Vocab | Vocabulary repo | Flip in both directions; type the word; listen to it and recall its meaning; say it. One of them is picked at random each time ([Vocabulary](./architecture/vocabulary.md)) |

A session is a short round of cards, 20 by default, and **Keep going** starts another with the same sources.
It mixes memorize items that are due, the day's resurface items and new items. **Start learning** takes from all sources; **Learn** takes from one.
There is one daily limit on new items. When it is used up and there is nothing else ready in a source, the user can choose to start a few more new items from that source.

## Courses and lessons

A course teaches a topic the way a language app teaches a language: in short lessons, one after another, each handing what it taught to spaced repetition.

> In a museum, a woodblock print by Hokusai catches your eye.
> You ask Claude for a notablia course on Hokusai's life and work.
> It researches the topic, names its sources and writes a course of a dozen lessons, with the facts worth keeping as items.
> You add the course in notablia and read its preview.
> On the way home you do the first lesson, and its five items come back in tomorrow's session.

- **A course is a source with lessons.** It is written like any other source: by an agent with a skill in a repository, by an agent through the MCP server, or as a file an agent hands the user. notablia's own [common feeds](./architecture/common-feeds.md) can be courses too; the sample feed is a short course on how notablia works.
- **Lessons come in order.** A course is linear: its lessons follow the order of the feed, and consecutive lessons can share a unit title. The next lesson is always clear.
- **A lesson takes a few minutes.** It is text, with practice of the course's items along the way. The exercises come from each item's kind, as everywhere else. A text can show a picture.
- **Sessions are simple, lessons are flexible.** A session is predictable: each item comes back as its kind's card, on its schedule. Its exercise varies, such as typing a word or putting a list in order ([Exercises](./architecture/exercises.md)). A lesson is where teaching happens, and it grows more immersive over time, like a Babbel lesson: new kinds of steps, such as multiple choice with an explanation for each answer, filling a gap, matching, ordering or short scenarios, are added to lessons one at a time, without changing sessions.
- **Lessons open the door to spaced repetition.** An item a lesson practises isn't a new item until the lesson is finished, and the answer in the lesson is its first rating. Items no lesson practises come as new items, as they do today.
- **Lessons are separate from sessions.** In **Today**, the next lesson's card sits beside **Your cards**. It shows the lesson's place ("Next lesson · 3 of 12") and a **Continue** or **Start** button. Sessions then review what the lessons taught.
- **Progress is visible.** A course's card in **Library** shows how many lessons are done and how many items the user knows. [Progress](./architecture/statistics.md) shows how learning is going across their sources. Rewards come later, to keep the habit going.
- **The user reviews before learning.** A course arrives like any other source or update, with a preview of what it holds and what it is based on. Its items link to the pages the agent checked them against, and the course credits the works it used ([Feed format](./architecture/feed-format.md)). What the agent couldn't check, it leaves out and says so. A link on each item lets the user check a fact when it comes up, which reading the whole course before learning it couldn't do ([Hosted sources](./architecture/hosted-sources.md#the-notablia-feed-skill)).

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

- Vocabulary lives in its own private repo and appears only in the app, not on the website.
- The first language pair is English and German. The model is generic: each word names its two languages, so any pair works.
- Words are stored as one spreadsheet-friendly table per topic, with word, translation, example sentence and notes. IDs are filled in automatically ([Vocabulary](./architecture/vocabulary.md#the-vocabulary-repository)).
- Words come from three places:
  - existing word lists, which are imported once; the owner's holds about 6,000 words, phrases and sentences
  - new single words, sentences (words and phrases are pulled out of them) or topics (a word list is generated for the topic)
  - for new entries, an agent fills in the translation, an example sentence, the part of speech and the article, and the author reviews everything in a pull request
- The repository's CI uploads the list with its sounds, so nothing private is published anywhere ([Uploads](./architecture/uploads.md)).
- Each word has a sound file: the recording that came with an imported word, or one generated with text-to-speech during the build.
- Progress is tracked per direction: understanding a word (English → German) and producing it (German → English) are separate skills, which never come up on the same day.
- To practise speaking, the user says the word and the browser's speech recognition checks it. Many browsers send the recording to a service of their maker for that, so it needs a connection and the user's permission; without either, another way to practise is picked. A word the browser mishears twice is rated by the user.

### Common feeds

- notablia publishes a few feeds of its own that anyone can add from a catalog in the app. The sample feed, a short course on how notablia works, is the first one.
- They are written in git in the notablia repository, by an agent with the `write-feed` skill, and reviewed in pull requests like any other change. The docs site publishes them, and the app's build bundles the catalog ([Common feeds](./architecture/common-feeds.md)).
- A feed based on someone else's work names it, and states its own license, in the feed itself; the app shows both.
- For now only the owner writes them.

### Private and future sources

- Private notes repositories build their feed with the same integration, and their CI uploads it with the same small script as a vocabulary list.
- Hosted sources hold content that has no repository. A hosted source is stored like every other feed, so it can be exported as `learn.json`, for example to give it to an agent to change, or to move it into a repository later.
- Any agent, Claude on the phone included, writes a `learn.json` file with notablia's public `notablia-feed` skill. The user adds the file in the app, and it becomes a hosted source; a newer file becomes a pending update, and removing it deletes it with its progress, since it has no address to come back by ([Hosted sources](./architecture/hosted-sources.md)).
- Coding agents also create hosted sources and add, change and remove their items through notablia's [MCP server](./architecture/mcp-server.md), which offers the writing guidance, the feed schema and every kind's description. They connect with an access token from **Agents and repositories**, under the button with the user's initial. A new source waits for the user to add it, and each change becomes a pending update that the user accepts in the app, like a change to any other source. A source with pictures, which can't go through the server, is uploaded from a folder and waits the same way.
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
- To learn a new topic, the user asks their agent for a course. notablia's public `notablia-feed` skill tells the agent how to research the topic, cite its sources, and split it into units, lessons and items.
- In a repository, agents edit its files with skills. Without one, an agent writes into a hosted source through notablia's MCP server, or writes a file the user adds in the app. All of them read the same [published feed schema](./architecture/feed-format.md#the-published-schema), so they write the same items.

## Content updates and reconciliation

```mermaid
flowchart TD
    newfeed["New feed version"] --> compare["Compare by item ID and revision"]
    accepted["Your accepted copy"] --> compare
    compare --> review["Today: update now or later"]
    review --> added["New: fresh progress"]
    review --> changed["Changed: progress kept, big changes can start over"]
    review --> removed["Removed: progress parked"]
    review --> same["Unchanged: nothing happens"]
```

- **Revisions:** the source's build computes a hash of each item's learning-relevant content. Whitespace and other formatting are normalized first, so reformatting doesn't create a new revision.
- **Detecting updates:** when the app opens, the backend checks the user's feeds by their ETag, each feed at most once an hour for all its users, and the source's CI can notify it at once. An upload from a repository, a change through the MCP server, or a file added in the app counts as a new version right away.
- **Where the comparison runs:** in shared code that the backend, the app and a source's build all use, against each user's accepted copy. Accepting an update on one device switches all of the user's devices.
- **Showing updates:**
  - A line in **Today** announces updates with **Review** and **Later**. It never interrupts a session or gets in the way of **Start learning**.
  - The **Updates** panel lists sources with counts of new, changed and removed items. **Show changes** opens the changes for a source, with the text **Before** and **Now**.
  - It flags big changes, where the part being tested was mostly rewritten, and starts them over unless the user keeps their progress.
  - Each source can instead be set to update automatically, keeping all progress.
- **Pausing and removing:** a source can be paused for a week, a month or until the user resumes it. Removing a source keeps its progress, so adding it again brings it back; a source from a file has no address to come back by, so removing it deletes it with its progress.
- **Outcomes:**
  - New items start with fresh progress and join the usual order for new items.
  - Changed items keep their progress.
  - Removed items are parked, not deleted. If an item comes back with the same ID, its progress comes back too.
- **History:** the backend keeps every revision its users learn from, storing identical text only once. Review events record which revision the user saw.
- **Safety net in the source's CI:** the shared comparison code also runs in the source's build, against the last published feed. It writes a changelog into each pull request, and fails the build if items disappear while near-identical items appear under new IDs.
- **Format versions:** if a feed uses a newer format than the app understands, the app asks the user to update the app instead of misreading the feed.

## Platforms, hosting and growth

- **Platforms:** the app is an installable web app (PWA) for browsers on laptops and desktops, and works offline first. Phones and tablets are left out for now: nothing is designed or tested for them ([Home page](./architecture/home.md#laptop-only)). They can come back once the app is good on the laptop, later also with app-store builds in a Capacitor wrapper.
- **Domain:** the app lives at `notablia.dev`, and the docs at `docs.notablia.dev` on GitHub Pages.
- **Backend and hosting:** both run on AWS Amplify Gen 3 in the Ireland region, eu-west-1 (see [Technology stack](./architecture/stack.md)):
  - Amplify Hosting serves the app as a static single-page app.
  - Amplify's managed sign-in (Better Auth) handles accounts and login. Users sign in with their Google account; there are no notablia passwords.
  - Managed PostgreSQL stores per-user data. Row-level security makes sure every user sees only their own rows.
  - The Data API is how the app reads and writes that data.
- **Beyond Amplify:** Amplify has no functions, scheduled jobs or file storage of its own. A separate stack, defined with AWS CDK in TypeScript, adds them in the same account and region:
  - Lambda functions check feeds on a schedule, accept uploads and CI notifications, and serve the MCP server for hosted sources.
  - S3 stores media; the app downloads them through the source function, many small files at once.
  - It also holds the IAM role GitHub Actions uses to deploy, and the cost alarm.
- **Sync:** review events form a log that only grows and syncs through the Data API with our own protocol. Devices poll for changes. Sending an event twice is harmless, and merging two devices' logs never conflicts.
- **Environments:**
  - `main` deploys to production.
  - Every other branch and its pull requests deploy to the preview environment, each with its own database.
  - Preview URLs are gated, so only the owner can open them.
  - Each developer or agent runs the whole backend locally in Docker.
- **Portability:** the feed format, the comparison step, the schedulers and the sync protocol are plain TypeScript packages with no AWS code. The data lives in standard PostgreSQL. The backend could be replaced without touching them.
- **Multi-user from day one:** every record belongs to a user, and registration is a setting: until open registration, the test-user list of notablia's Google sign-in decides who can sign in.
- **Open source:** the code is published under the MIT license.
- **Growth phases:**
  1. Personal: registration is closed and the owner is the only user.
  2. Invite-only: a few invited users.
  3. Open registration: once a privacy policy, an Impressum, data export and deletion, usage limits and cost alarms are in place, plus billing if the app ever charges. AWS takes care of servers, HTTPS and scaling, and of backups from Amplify's Pro plan on.

## Technology

Rows marked "Decided" are described, with their reasons, in [Technology stack](./architecture/stack.md). All other rows are proposals.

| Area | Choice | Status |
| --- | --- | --- |
| Backend and hosting | AWS Amplify Gen 3 in eu-west-1 (Ireland) | Decided |
| Authentication | Amplify's managed sign-in (Better Auth) with Google as the only sign-in method | Decided |
| Database and API | Managed PostgreSQL with row-level security; the Data API through `@aws-amplifygen3/backend-client-js`; schema in SQL migrations | Decided |
| App hosting and environments | Amplify Hosting: `main` to production, other branches to preview, previews gated | Decided |
| Docs site | Astro Starlight on GitHub Pages, public at `docs.notablia.dev`, built from `docs/` | Decided |
| Functions, schedules, media, CI access, cost alarm | AWS CDK in TypeScript: Lambda, EventBridge Scheduler, S3, a GitHub OIDC role, AWS Budgets | Decided |
| Repo layout | TypeScript monorepo with pnpm workspaces | Decided (in place) |
| Code quality | Biome, markdownlint, typos, Conventional Commits | Decided (in place) |
| App | React + Vite + TypeScript as a PWA (vite-plugin-pwa), with a Capacitor wrapper later | Decided |
| Storage on the device | IndexedDB through Dexie | Decided |
| Scheduling | `ts-fsrs` plus a custom resurface scheduler, in a shared package | Decided |
| Feed format | A versioned JSON Schema plus shared TypeScript types, published as a package | Decided |
| MCP server for hosted sources | The source function speaking MCP over Streamable HTTP, with access tokens, behind CloudFront at `mcp.notablia.dev` | Decided |
| Source tooling | An Astro integration that builds and checks `learn.json` from content collections or folders, and checks IDs | Proposed |
| Uploads from private repositories | One script without dependencies, `upload.mjs`, and access tokens | Decided |
| UI | Tailwind CSS v4 with notablia's tokens, shadcn/ui on Radix, Lucide icons, Fontsource for the content serif; Ladle as the component catalogue | Decided |
| Tests | Vitest for unit tests; Playwright for end-to-end, screenshot and accessibility (axe) tests | Decided |
| Text-to-speech | Amazon Polly, run by the author with the AWS CLI, for words without a recording | Decided |
| Website | Astro, in the tim-gross repo | Proposed |

## How we work: documentation-driven design

The docs describe the desired state of the app, and the code's job is to catch up with them.
They are published at `docs.notablia.dev`.

- The user guide in `docs/guide/` describes what a user does and sees. Its table of contents, written before any milestone starts, is the long-term goal in detail.
- The architecture docs in `docs/architecture/` describe what users don't see: behavior rules and edge cases, data model, protocols and the stack. Rules that tests check have stable IDs.
- [Milestones](./milestones.md) cut the user guide into slices the owner can use, and track what is done.
- New screens start as clickable HTML prototypes with mocked data. A rough [vision prototype](./prototypes/vision/index.html) sketches the whole app after the last milestone, to discuss the direction.
- Every change starts as a documentation change, which the owner reviews. Implementation, mostly by agents, follows the reviewed docs.

[Documentation](./development/documentation.md) describes the process and the format in detail.

## Open questions

1. **Business model:** free, or billing before phase 3? The code is MIT-licensed either way.
2. **Markdown conventions:** the exact syntax for quotes, item IDs and policy overrides. This belongs in the feed format reference.
3. **Voices:** which of Amazon Polly's American voices sounds best for single words still needs a listen.
4. **Data model:** the tables for sources, revisions and accepted copies are in [Data model](./architecture/data-model.md). Review events and their sync are in [Sync](./architecture/sync.md).
5. **Agents in Claude's apps:** Claude on the web, the desktop and the phone can connect to the MCP server as a custom connector, either with OAuth or with a fixed token in a request header, which works on every plan ([Claude's connector authentication](https://claude.com/docs/connectors/building/authentication)). A token would work today, but on Team and Enterprise plans an Owner adds the connector for the whole organization, so everyone would share one person's token. OAuth needs an authorization server, and whether Amplify's managed sign-in can act as one is untested. Which of the two to offer is decided later. Until then, an agent in Claude's apps hands the user a `learn.json` file to add in the app (M7c), and access tokens serve coding agents (M7d).
6. **Contributions to common feeds:** for now only the owner writes them, in the notablia repository. They may later move to an open-source repository of their own that accepts contributions. The app's catalog is then no longer built from them but fetched ([Common feeds](./architecture/common-feeds.md#the-catalog)).
7. **Commitment:** what keeps people to a learning routine, and how some healthy competition could help without turning into pressure. Which rewards help is decided with the rewards milestone (M14), after the statistics have been in use. Two findings to start from: Duolingo kept more learners when [one lesson was enough for the streak](https://blog.duolingo.com/improving-the-streak/) instead of the whole daily goal, and in a study of retrieval practice, [points raised motivation but not learning](https://doi.org/10.1016/j.chb.2025.108862). Rewards beyond the user's own progress need their own investigation; social features stay a non-goal until then.
