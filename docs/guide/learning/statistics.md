---
type: Reference
title: Statistics
description: What you remembered, your last 30 days, the reviews coming up, how far you are in each source, and your quotes.
status: draft
tags: [guide, learning]
---

# Statistics

The **Statistics** tab shows how your learning is going.
It counts everything you've learned so far, on all your devices, and works offline.
Reviews you made offline on another device join once that device is back online ([Learn offline and on several devices](./offline-and-devices.md)).

Before your first session, it says "Nothing to show yet.".

![The Statistics tab after a few weeks: Remembered with 92%, 35 of 38 cards; History with 98 cards on 23 of the last 30 days as bars, one per day; and the start of Forecast](./images/statistics.png)

## Remembered

The share of cards you still knew when they came back on a later day, over the last 30 days: every rating except **Again** counts as remembered.
Cards you see for the first time, and cards that come back within the same day, aren't counted.

notablia aims for about 90%, and plans each card's next review for the moment you'd remember it about 9 times out of 10.

- **Around 90%** is where it should be.
- **Well below 90%** can mean that cards wait past their day: the longer they are overdue, the more of them you forget. Learning on more days helps, and so do fewer new items per day ([Settings](../account/settings.md)).
- **Close to 100%** isn't better: your cards come back earlier than they need to. Choose **Easy** for the ones you knew at once, and **Again**, not **Hard**, for the ones you had forgotten (see [Answer exercises and rate yourself](./answer-and-rate.md)).

The share appears once 20 cards have come back.

## History

The cards you went through on each of the last 30 days, with the total and the number of days you learned.
Each time a card came up counts, and so do quotes and the exercises in lessons.
A day starts at 4:00, so a session after midnight still counts for the evening before.

## Forecast

The cards that come due on each of the next 14 days, starting tomorrow.
What is due today is on [Today](./today-screen.md).

It counts the cards you've already started, each one once.
New items come on top, and so do cards you forget, because they come back sooner.
Paused sources are left out until you resume them.

## By source

How far you are with the items you memorize in each source:

| Count | Means |
| --- | --- |
| **Known** | The item comes back after 21 days or more |
| **Learning** | You've started the item, and it still comes back more often |
| **Not started** | A new item, or one that waits for its lesson |

![Further down on the Statistics tab: Forecast with 1 card tomorrow and 8 in the next 7 days as bars; By source with How notablia works, 12 known and 1 learning, and Learning science basics, 9 known, 9 learning and 5 not started, each with a divided bar; and Quotes, of which 13 came back, 3 more often and 3 less often](./images/statistics-sources.png)

A word counts as one item, and is known once it is known in both directions ([Vocabulary](../content/vocabulary.md)).
A known item that you forget goes back to learning.
Quotes and reference items aren't counted, because there is nothing to recall.
How many lessons of a course you've finished is on the course's own screen (see [Work through a course](./courses.md)).

## Quotes

How many quotes came back in the last 30 days, and how often you asked for one **More often** or **Less often** (see [Resurfacing quotes](../content/resurfacing-quotes.md)).

## When you remove a source

- **A source you added by URL, or a common feed:** what you learned stays in your statistics.
- **A source from a file or from your agent:** removing it deletes its progress, so its cards leave your statistics too (see [Pause or remove a source](../sources/pause-or-remove.md)).

How the numbers are counted is described in [Statistics](../../architecture/statistics.md).
