---
type: Explanation
title: What notablia is
description: What notablia does with your notes, and how it differs from a flashcard app.
status: draft
tags: [guide, getting-started]
x-notablia-planned: M1
---

# What notablia is

notablia is a learning app for people who keep their notes as Markdown in git.
It brings your notes back at the right time and in the right form.
What you must recall comes back as exercises on a schedule, and what you want to keep in mind comes back now and then.

## Your notes stay in git

You write a note once, as plain Markdown in your repository.
The build that turns your notes into a website also writes a learning feed, `learn.json`, and notablia subscribes to that feed by URL.
Each `##` section of a notes page becomes one learning item, and so does each quote in your book and podcast notes.

You never write cards, and you never edit content inside the app.
To fix or extend an item, you change the note, and the next build publishes a new feed.

See [How notes become learning items](../authors/how-notes-become-items.md) and [The feed format](../authors/feed-format.md).

## Each item comes back the way it should

A flashcard app treats every card the same way: you must recall it, on a schedule.
Much of what you write down isn't meant to be memorized, so notablia gives each item a learning policy instead.

| Policy | What happens | Typical content |
| --- | --- | --- |
| Memorize | Comes back on a spaced-repetition schedule until you know it | Definitions, commands, vocabulary |
| Resurface | A few items come back each day to read again, with no right or wrong | Quotes from books and podcasts |
| Reference | Never scheduled, but you can search for it | Cheat sheets |
| Off | Not learning material; it stays on your website only | Hike reports, journal entries |

Each kind of page has a default policy, and you can override it for a page or a single item.
See [Learning policies](../content/learning-policies.md).

## Exercises fit the content

A flashcard has a front and a back.
notablia generates the exercises from what an item is:

| Item | Exercises |
| --- | --- |
| A concept from your notes | Flip the card, type the term, pick the right answer |
| A quote | Read it again, guess which book it's from, fill in the key phrase, listen to the podcast clip |
| A list | Put the entries in order, match pairs |
| A comparison | Match each statement to its side |
| A command | Type the command |
| A vocabulary entry | Translate in both directions, type the word, listen and pick, fill the gap in an example sentence |

You write notes, not exercises.
See [What you learn](../content/) for each kind of content.

## What notablia isn't

- **Not a note editor.** You write and change content in your repository; the app only shows it.
- **Not a card editor.** There are no cards to create by hand; every item comes from a note.
- **Not open for registration yet.** notablia is in its personal phase, and only allowlisted Google accounts can sign up.
- **Not self-hostable.** The code is open source under the MIT license, but `notablia.dev` is the only instance, and running your own is not supported.

## Next steps

- [Create an account](./create-an-account.md) to start learning.
- Read [For source authors](../authors/) to publish a feed from your own notes.
