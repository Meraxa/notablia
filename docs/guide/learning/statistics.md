---
type: Reference
title: Statistics
description: What you remembered, your last 30 days, the reviews coming up, how far you are in each source, and your quotes.
status: draft
tags: [guide, learning]
---

# Statistics

**Progress** on your home page shows how your learning is going.
It counts everything you've learned so far, on all your devices, and works offline.
Reviews you made offline on another device join once that device is back online ([Learn offline and on several devices](./offline-and-devices.md)).

**Progress** appears after your first rating or feedback on a quote.

![Progress on the home page after a few weeks: Remembered, Last 30 days and Coming up side by side](./images/statistics.png)

## Remembered

The share of cards you still knew when they came back on a later day, over the last 30 days: every rating except **Again** counts as remembered.
Cards you see for the first time, and cards that come back within the same day, aren't counted.

notablia aims for about 90%, and plans each card's next review for the moment you'd remember it about 9 times out of 10.

- **Around 90%** is where it should be.
- **Well below 90%** can mean that cards wait past their day: the longer they are overdue, the more of them you forget. Learning on more days helps, and so do fewer new items per day ([Settings](../account/settings.md)).
- **Close to 100%** isn't better: your cards come back earlier than they need to. Choose **Easy** for the ones you knew at once, and **Again**, not **Hard**, for the ones you had forgotten (see [Answer exercises and rate yourself](./answer-and-rate.md)).

The share appears once 20 cards have come back.

## Last 30 days

The cards you went through on each of the last 30 days, with the total and the number of days you learned.
Each time a card came up counts, and so do quotes and the exercises in lessons.
Marking an item **Never ask again** doesn't count as a card.
A day starts at 4:00, so a session after midnight still counts for the evening before.

## Coming up

The cards that come due on each of the next 14 days, starting tomorrow.
**Your cards** counts what is due today (see [your home page](./home-page.md#today)).

It counts the cards you've already started, each one once.
New items come on top, and so do cards you forget, because they come back sooner.
Paused sources are left out until you resume them, and so are items you marked **Never ask again**.

## Everything you learn

Under **Remembered**, a bar shows how far you are with the items you memorize across all your sources. Each source's card in **Library** shows its own bar.

| Count | Means |
| --- | --- |
| **Known** | The item comes back after 21 days or more, or you marked it **Never ask again** |
| **Learning** | You've started the item, and it still comes back more often |
| **Not started** | A new item, or one that waits for its lesson |

![The Library cards for How notablia works and Learning science basics, with a progress bar and a count of known items on each card](./images/statistics-sources.png)

A word counts as one item, and is known once it is known in both directions or marked **Never ask again** ([Vocabulary](../content/vocabulary.md)).
A known item that you forget goes back to learning.
An item you start over is **Not started** again; the cards of your past days stay in **Last 30 days**.
Quotes and reference items aren't counted, because there is nothing to recall.
For a course, its card in **Library** also shows how many lessons you've finished (see [Work through a course](./courses.md)).

## Quotes

Under **Last 30 days**, **Quotes** shows how many came back and how often you asked for one **More often** or **Less often** (see [Resurfacing quotes](../content/resurfacing-quotes.md)).

## When you remove a source

- **A source you added by URL, or a common feed:** what you learned stays in your statistics.
- **A source from a file or from your agent:** removing it deletes its progress, so its cards leave your statistics too (see [Pause or remove a source](../sources/pause-or-remove.md)).

How the numbers are counted is described in [Statistics](../../architecture/statistics.md).
