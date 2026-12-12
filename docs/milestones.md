---
type: Roadmap
title: Milestones
description: The order in which notablia comes true, the guide pages each milestone delivers, and what is done.
status: draft
tags: [roadmap, milestones, process]
---

# Milestones

Each milestone is a slice the owner can use, and it delivers a set of pages in the user guide.
A milestone is done when every page it delivers is true.
[Documentation](./development/documentation.md) describes how a milestone is worked out and delivered.
This page is the only place that tracks status.

Each guide page carries the milestone that makes it true in its `x-notablia-planned` key, and this table lists them.
A page can describe more than its milestone's core, for example every exercise for a kind of content; it belongs to the milestone that makes all of it true.

| # | Milestone | You can… | Guide pages | Status |
| --- | --- | --- | --- | --- |
| M0 | Foundation | – (repository, tooling, deployment to `notablia.dev`, preview environments and their cleanup) | – | Done |
| M1 | Docs site | read these docs at `docs.notablia.dev` and click through prototypes | [What notablia is](./guide/getting-started/what-is-notablia.md) | Done |
| M2 | Account | create an account with your Google account, sign in and out, and install the app | [Create an account](./guide/getting-started/create-an-account.md); [Install the app](./guide/getting-started/install-the-app.md) | Done |
| M3 | First source and session | fetch the sample feed, add it as a source by URL and learn it with flip cards, scheduled by FSRS, offline | [Add your first source](./guide/getting-started/add-your-first-source.md); [Your first session](./guide/getting-started/your-first-session.md); [Answer exercises and rate yourself](./guide/learning/answer-and-rate.md); [Add a source by URL](./guide/sources/add-a-source.md) | Done |
| M4a | Today and quotes | start from the Today screen and move between Today, Sources and Account; learn in rounds of 20 cards; book and podcast quotes resurface in your sessions; change your settings | [Resurfacing quotes](./guide/content/resurfacing-quotes.md); [Run a session](./guide/learning/run-a-session.md); [Settings](./guide/account/settings.md); [The Today screen](./guide/learning/today-screen.md) | Done |
| M4b | Reference and search | look up reference items by search, and see how the learning policies differ | [Learning policies](./guide/content/learning-policies.md); [Reference items](./guide/content/reference-items.md) | Done |
| M5 | Several devices | continue on the phone where you left off at the desk | [Learn offline and on several devices](./guide/learning/offline-and-devices.md) | Done |
| M6 | Content updates | see what changed in your sources, accept updates, pause or remove a source | [Keep your content up to date](./guide/sources/content-updates.md); [Pause or remove a source](./guide/sources/pause-or-remove.md) | Done |
| M7a | Common feeds | add feeds that notablia publishes for everyone from a catalog; the owner's agent writes them in the notablia repository with an item-writing skill | [Add a common feed](./guide/sources/add-a-common-feed.md) | Next |
| M7b | Agent-written sources | create a personal access token, connect a coding agent to notablia's MCP server, let it turn your ideas into hosted sources that you review in the app, and export a hosted source as `learn.json` | [Add content with an agent](./guide/authors/add-content-with-an-agent.md) | Planned |
| M7c | Publishing notes | publish `learn.json` from the tim-gross website and learn your real notes | [The feed format](./guide/authors/feed-format.md); [How notes become learning items](./guide/authors/how-notes-become-items.md); [Publish a feed from an Astro site](./guide/authors/publish-from-astro.md); [Write book notes](./guide/authors/write-book-notes.md); [Write notes and concepts](./guide/authors/write-notes-and-concepts.md); [Write podcast notes](./guide/authors/write-podcast-notes.md) | Planned |
| M8 | Vocabulary | practise vocabulary from your own vocabulary repository | [Build a vocabulary list](./guide/authors/build-a-vocabulary-list.md); [Vocabulary](./guide/content/vocabulary.md) | Planned |
| M9 | More exercises and media | practise lists, comparisons, commands and quotes in more ways, and learn items with images, sounds, diagrams and podcast clips | [Add images, sounds and diagrams](./guide/authors/add-images-and-sounds.md); [Write lists, comparisons and commands](./guide/authors/write-lists-comparisons-commands.md); [Book quotes](./guide/content/book-quotes.md); [Commands](./guide/content/commands.md); [Images, sounds and diagrams](./guide/content/images-sounds-diagrams.md); [Lists and comparisons](./guide/content/lists-and-comparisons.md); [Notes and concepts](./guide/content/notes-and-concepts.md); [Podcast quotes](./guide/content/podcast-quotes.md) | Planned |
| M10 | Progress | see statistics, streaks and a forecast | [Your progress](./guide/learning/your-progress.md) | Planned |
| M11 | Private sources | upload a feed from a private repository with the CLI | [Upload a private source with the CLI](./guide/authors/upload-with-cli.md) | Planned |
| M12 | Invite-only | invite others, and let anyone export or delete their data | [Export your data and delete your account](./guide/account/export-and-delete.md); [Invite someone](./guide/account/invite-someone.md) | Planned |

M7a to M7c are three slices that bring content in from outside: common feeds first, because they try out the item-writing skill cheaply in reviewed pull requests; then the owner's own ideas through an agent; then the owner's notes, once they are ready to be published.

After M12 comes open registration, once a privacy policy, an Impressum, usage limits and cost alarms are in place. Reminders and notifications are not planned.
