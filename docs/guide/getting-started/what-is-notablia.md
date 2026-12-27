---
type: Explanation
title: What notablia is
description: What notablia does with your notes and the courses your agent writes, and how it differs from a flashcard app.
status: draft
tags: [guide, getting-started]
---

# What notablia is

notablia is a learning app for people who learn with an agent, such as Claude, or keep their notes as Markdown in git.
It teaches what you want to learn and brings it back at the right time and in the right form.
What you must recall comes back as exercises on a schedule, and what you want to keep in mind comes back now and then.

## Learn any topic as a course

Something catches your interest: a painter in a museum, a period of history, a tool you use at work.
Ask your agent for a notablia course on it.
The agent researches the topic and writes a course of short lessons, with the facts worth keeping as items, as a file that you add in notablia, or a coding agent writes it straight into notablia.

Each lesson takes a few minutes, and what it teaches then comes back in your sessions until you know it.
Your progress through each course and your statistics show how far you've come.
notablia runs no AI of its own: your agent does the writing, and notablia teaches, schedules and keeps your progress.

See [Work through a course](../learning/courses.md), [Statistics](../learning/statistics.md), [Write with your agent](../authors/write-with-your-agent.md) and [Add content with an agent](../authors/add-content-with-an-agent.md).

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
| Study | You work through it once, lesson by lesson, and it hands what it taught to your reviews | The lessons of a course |
| Memorize | Comes back on a spaced-repetition schedule until you know it | Definitions, commands, vocabulary |
| Resurface | A few items come back each day to read again, with no right or wrong | Quotes from books and podcasts |
| Reference | Never scheduled, but you can search for it | Cheat sheets |
| Off | Not learning material; it stays on your website only | Hike reports, journal entries |

Each kind of page has a default policy, and you can override it for a page or a single item.
An agent that writes a course chooses the policies for you.
See [Learning policies](../content/learning-policies.md).

## Exercises fit the content

A flashcard has a front and a back.
notablia generates the exercises from what an item is:

| Item | Exercises |
| --- | --- |
| A concept from your notes | Flip the card, name it from its explanation |
| A quote | Read it again, guess which book it's from, fill in the key phrase, listen to the podcast clip |
| A list | Put the entries in order, match each explanation to its entry |
| A comparison | Match each statement to its side |
| A command | Type the command |
| A diagram | Put hidden labels back in their places |
| A word | Recall it in both directions, type it, hear it, say it |

You write notes, not exercises.
See [What you learn](../content/) for each kind of content.

## What notablia isn't

- **Not a note editor.** You write and change content in your repository; the app only shows it.
- **Not a card editor.** There are no cards to create by hand; every item comes from a note or from your agent.
- **Not an AI tutor.** notablia runs no AI itself. Your own agent writes the courses, and you review them before you learn.
- **Not open for registration yet.** notablia is in its personal phase, and only invited Google accounts can sign in.
- **Not self-hostable.** The code is open source under the MIT license, but `notablia.dev` is the only instance, and running your own is not supported.

## Next steps

- [Create an account](./create-an-account.md) to start learning.
- Read [For source authors](../authors/) to publish a feed from your own notes, or to let your agent write a course.
