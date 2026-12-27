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
| M7a | Common feeds | add feeds that notablia publishes for everyone from a catalog; the owner's agent writes them in the notablia repository with an item-writing skill | [Add a common feed](./guide/sources/add-a-common-feed.md) | Done |
| M7b | Courses and lessons | work through a course lesson by lesson, starting with the short course on how notablia works; each lesson's items join your reviews once you finish it; see how far you are in each course | [Work through a course](./guide/learning/courses.md); [Write a course](./guide/authors/write-a-course.md) | Done |
| M7c | Courses from a file | ask your agent, such as Claude on your phone, for a course or another source with notablia's `notablia-feed` skill; add the `learn.json` file it writes and review it in the app; update it with a newer file, export it, and remove it | [Add a source from a file](./guide/sources/add-from-a-file.md); [Write with your agent](./guide/authors/write-with-your-agent.md) | Done |
| M7d | Agents through MCP | create an access token, connect a coding agent such as Claude Code to notablia's MCP server and let it write a course or another source straight into notablia; review its new sources and changes in the app | [Add content with an agent](./guide/authors/add-content-with-an-agent.md) | Done |
| M8 | Statistics | see how much you remember, what you learned in the last 30 days, which reviews are coming up, and how far you are in each source | [Statistics](./guide/learning/statistics.md) | Done |
| M10a | Words | learn the words of your own vocabulary repository in both directions, with flip cards and by typing them | [Build a vocabulary list](./guide/authors/build-a-vocabulary-list.md); [Vocabulary](./guide/content/vocabulary.md) | Done |
| M10b | Sounds and uploads | hear words and say them; have a private repository upload its feed and its sounds by itself | [Listen to words and say them](./guide/content/listen-and-speak.md); [Upload a source from a private repository](./guide/authors/upload-from-a-repository.md) | Done |
| M10c | Ready for every day | rely on notablia for daily learning: it tells you when saving or syncing fails, stays fast with thousands of words, and lets you download your progress | [Download your progress](./guide/account/download-your-progress.md) | Done |
| M11a | Pictures | see a picture with your words, in concepts and in lessons, also offline | [Pictures](./guide/content/pictures.md); [Add pictures](./guide/authors/add-pictures.md) | Done |
| M11b | Exercises for notes | practise lists, comparisons and commands, and concepts in more ways than a flip card | [Commands](./guide/content/commands.md); [Lists and comparisons](./guide/content/lists-and-comparisons.md); [Notes and concepts](./guide/content/notes-and-concepts.md); [Write lists, comparisons and commands](./guide/authors/write-lists-comparisons-commands.md) | Done |
| M15 | One home page | see your cards, lessons, library and progress on one page made for the laptop, and open everything else over it | [Your home page](./guide/learning/home-page.md) | Next |
| M11c | Diagrams | recall the hidden labels of a diagram | [Diagrams](./guide/content/diagrams.md); [Draw diagrams](./guide/authors/draw-diagrams.md) | Planned |
| M11d | Quotes and clips | guess the book of a quote, fill in its key phrase, and hear a podcast clip | [Book quotes](./guide/content/book-quotes.md); [Podcast quotes](./guide/content/podcast-quotes.md) | Planned |
| M9 | Publishing notes | publish `learn.json` from the tim-gross website and learn your real notes | [The feed format](./guide/authors/feed-format.md); [How notes become learning items](./guide/authors/how-notes-become-items.md); [Publish a feed from an Astro site](./guide/authors/publish-from-astro.md); [Write book notes](./guide/authors/write-book-notes.md); [Write notes and concepts](./guide/authors/write-notes-and-concepts.md); [Write podcast notes](./guide/authors/write-podcast-notes.md) | Planned |
| M13 | Invite-only | invite others, and let anyone export or delete their data | [Export your data and delete your account](./guide/account/export-and-delete.md); [Invite someone](./guide/account/invite-someone.md) | Planned |
| M14 | Rewards | keep a daily streak, reach a daily goal, and collect points and badges | [Streak, daily goal, points and badges](./guide/learning/rewards.md) | Planned |

M7a to M7d bring content in from outside and give it a shape to learn from: common feeds first, because they try out the item-writing skill cheaply in reviewed pull requests; then courses, tried out the same way as a common feed; then courses and other sources that your agent writes, first as a file and then through the MCP server.
The file comes first because it works with any agent, Claude's phone app included, and needs no tokens; the MCP server then saves coding agents the detour through a file.
Statistics follow right away: they show whether the learning works, from what the app already records.
Rewards wait until the statistics have been in use for a while, so what earns a reward is chosen from experience ([Vision](./vision.md#open-questions), question 7).
Vocabulary and more exercises come before publishing notes (M9): the owner's website isn't built with Astro yet, so there is no build to add the feed to.
The technical notes come first then; whether the book and podcast quotes follow is decided with that milestone.
M15 comes before the rest of M11: the app was built for phones first, and on the laptop its parts were hard to find. Phones are left out from then on ([Home page](./architecture/home.md#laptop-only)).
M11 is split into parts, each useful by itself. Pictures come first, because the owner's vocabulary already has one for every word, and the quotes last, because no source of the owner's brings any yet.
Vocabulary itself started with the words alone (M10a), because they need nothing new on the backend; uploads from a private repository, once a milestone of their own (M12), come with the sounds, which a file can't carry.

After M10c, the owner starts a trial: learning with notablia every day.
M10c brought what that needs beyond features:

- no backup of the database, which Amplify's free plan can't restore, but a copy of the user's progress that can be stored in an account again ([Infrastructure](./architecture/infrastructure.md#no-database-backup))
- one learning event the server can't read no longer holds back all later ones
- failures to save, sync or download that the user sees, and no empty page after an error
- an email to the owner when the source function fails, and a limit on how many of its instances run at once
- an app that stays fast on a phone with 12,500 cards and 50,000 learning events ([Device data](./architecture/device-data.md#speed))

After M14 comes open registration, once a privacy policy, an Impressum, usage limits and cost alarms are in place. Reminders and notifications are not planned.
