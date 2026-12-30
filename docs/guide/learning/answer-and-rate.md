---
type: How-to
title: Answer exercises and rate yourself
description: How to answer each kind of exercise, and how your answers and ratings schedule the next review.
status: draft
tags: [guide, learning]
---

# Answer exercises and rate yourself

In a session, notablia shows one exercise at a time.
Quotes are not rated: you tell notablia whether you want them more or less often (see [Resurfacing quotes](../content/resurfacing-quotes.md)).
This page describes how to answer each kind, and what your rating does.
[Your first session](../getting-started/your-first-session.md) walks you through a whole session.

## Flip cards

A flip card shows a term and asks you to recall what it means.
Every item from your notes comes as a flip card the first time (see [Notes and concepts](../content/notes-and-concepts.md)).

1. Recall the explanation in your own words.
2. Select **Show answer**, or press the space bar.
3. Compare what you recalled with the explanation, then rate yourself:

   ![The Forgetting curve card turned over in the session window, with its explanation, Open in source and the four ratings with their intervals](./images/answer.png)

**Open in source**, below the explanation, opens the page the item comes from.
Use it to read more, or, if it is your own source, to fix an item that is wrong or unclear.

## Rate yourself

| Rating | Key | Choose it when |
| --- | --- | --- |
| **Again** | 1 | You didn't remember, or remembered something wrong. |
| **Hard** | 2 | You remembered, but only with real effort or partly. |
| **Good** | 3 | You remembered after a moment's thought. |
| **Easy** | 4 | You knew it at once, without effort. |

Each rating shows when the card comes back if you choose it, such as "10 min" or "4 d".
**Good** is the rating for most cards you remember.
Keep **Easy** for cards that are really effortless, and **Hard** for real struggles: a card rated **Hard** comes back sooner than with **Good**, and too many **Hard** ratings make notablia show you cards more often than you need.

A rating can't be undone.
If you tapped the wrong one, nothing is lost: notablia adjusts at the card's next review.

For an item you already know, don't rate it: **Never ask again**, below the card or with Ctrl+Enter (on a Mac Cmd+Enter), takes it out of your sessions for good.
You can undo it right afterwards, and take the item back later (see [Run a session](./run-a-session.md#never-ask-again)).

## How your ratings schedule the next review

notablia uses FSRS, an algorithm that estimates how long you will remember each card.

- **Again** means you have forgotten. The card comes back in a few minutes, in the same session, and later reviews start over with short intervals.
- **Hard**, **Good** and **Easy** mean you remembered. The card's next review moves further away, the more so the easier it was and the longer you had remembered it.
- notablia aims for you to remember about 9 in 10 cards when they come back. Forgetting one now and then is expected, not a failure.

A new card first comes back after minutes, then after days, and later after weeks and months.
Cards learned on the same day spread out over neighbouring days, so they don't all come back at once.

## When a day starts

A learning day starts at 4:00 in the morning.
A session after midnight still counts towards the evening before, so it doesn't bring a new batch of new items.

## More exercises

Other kinds of content get other exercises: typing a word of your [vocabulary](../content/vocabulary.md) or a [command](../content/commands.md), putting a [list](../content/lists-and-comparisons.md) in order, matching statements, and filling in the labels of a [diagram](../content/diagrams.md).
They are described on each content page in [What you learn](../content/), and arrive in later versions of notablia.

How notablia schedules your cards is described in [Scheduling](../../architecture/scheduling.md).
