---
type: How-to
title: Reference items
description: Reference items are never scheduled; you look them up with Search, which finds every item on your device, also offline.
status: draft
tags: [guide, content, search]
---

# Reference items

Some notes aren't for memorizing, but you still want them close at hand: the git commands for undoing things, the HTTP status codes, a table of shortcuts.
In notablia they are **reference items**.
They never come up in a session, and you find them with **Search** when you need them.

Search finds every item in your sources: reference items, the items you memorize and your quotes.
It runs on your device, so it works offline too.

![Search before anything was opened: the field Search your items, the filter All, Lessons, Cards, Quotes and Reference, the hint, and the reference items of the sample feed from A to Z](./images/search.png)

## Look something up

1. Select the **Search** tab.
2. Type a few words into **Search your items**, such as `git undo`.
   The results update as you type.
   Each result shows its source and what it is: a lesson, a card, a quote or a reference item.
3. Select a result to open it in place.
   It shows the whole item, where it comes from, and **Open in source**.
   Select it again to close it. Opening another result closes the one that was open.

![Search for "ratings glance": 1 item, The four ratings at a glance opened in place with its table of ratings, keys and when to choose them, For reference, never in sessions, and Open in source](./images/search-result.png)

### What a search finds

An item matches when every word you type is the start of a word in it.
`git und` finds "git: undo things", but `it` doesn't find "git".
Capital letters and accents don't matter: `cafe` finds "Café".

Search looks at:

| Item | Searched |
| --- | --- |
| A concept | Its term, its other names, its explanation and the name of its source |
| A command | What it does, the command, its note and the name of its source |
| A list or a comparison | Its title, its entries or statements, its note and the name of its source |
| A diagram | Its title, its boxes, the texts on its arrows, its note and the name of its source |
| A word | The word, its translation, its example sentence, its note and the name of its source |
| A quote | The quote, the book or podcast, its author, the author's note and the name of its source |
| A lesson | Its title, its unit, its text and the name of its course |

Results whose term matches come first, or a quote's book or podcast, then the rest.
Each group is sorted from A to Z.

### Filter by policy

Above the results, choose which items to search:

| Filter | Shows |
| --- | --- |
| **All** | Every item |
| **Lessons** | The lessons of your courses; shown only when you have a course |
| **Cards** | Items you memorize with flip cards |
| **Quotes** | Quotes that resurface now and then |
| **Reference** | Reference items |

[Learning policies](./learning-policies.md) explains the difference.
With a filter other than **All** and nothing typed, Search lists every item of that policy from A to Z, so **Reference** lets you browse all your reference items.

### Before you type

With **All** and nothing typed, Search shows the last 10 items you opened, newest first, under **Recently opened**.
This list is kept only on the device you use.

The first time, nothing has been opened yet.
Search then shows your reference items from A to Z, so you have something to browse.

Long lists show 50 items at a time. **Show more** adds the next 50.

## What an opened item shows

| Part | Shows |
| --- | --- |
| The content | A concept's or reference item's term and explanation, or a quote with its book or podcast, author and note, in the reading font |
| The source | The name of the source it comes from |
| Its status | One line on where the item stands, see below |
| **Open in source** | The note the item comes from, in a new tab |
| **Open lesson** | For a lesson you finished or the next one: opens it ([Work through a course](../learning/courses.md)) |

An opened lesson shows its unit and status instead of its text.

The status line depends on what the item is:

| Item | Status, for example |
| --- | --- |
| A card | "Next review in 8 days", "Next review tomorrow", "Due now", or "New, not learned yet" |
| A word | One line for each direction, such as "English to German: Next review in 8 days" ([Vocabulary](./vocabulary.md)) |
| A quote | "Came back 3 days ago", "Came back today", or "Hasn't come back yet" |
| A reference item | "For reference, never in sessions" |
| A lesson | "Lesson 3 of 12 · Finished", with "Updated", "Next" or "Locked" in place of "Finished" |

An item a lesson practises says "Comes with the lesson How a card comes back" until you finish that lesson.

Opening an item in Search changes nothing about when it comes back.

## When nothing matches

Search says "Nothing matches your search." and suggests fewer words or another filter.
Without any source, it says "Add a source to search its items." with **Add a source**.

## Make an item a reference item

Whether an item is a reference item is decided by its source, not in the app.
In a feed, a concept gets the policy `reference` (see [the feed format](../authors/feed-format.md)).
A concept's explanation can hold a table, which suits a cheat sheet.
When you write your own notes, you choose the policy per page or per item, as described in [Write notes and concepts](../authors/write-notes-and-concepts.md).

The sample feed has a few reference items, such as **The four ratings at a glance**, so you can try Search right after adding it.
