---
type: How-to
title: Reference items
description: Look up reference items and anything else you learn from the search field on your home page, even offline.
status: draft
tags: [guide, content, search]
---

# Reference items

Some notes aren't for memorizing, but you still want them close at hand: the git commands for undoing things, the HTTP status codes, a table of shortcuts.
In notablia they are **reference items**.
They never come up in a session. Use the search field at the top of the home page to find them across all your sources, or [browse one source](../sources/browse-items.md) to read them in its own order.

Search finds every item in your sources: reference items, the items you memorize and your quotes.
It runs on your device, so it works offline too.

![The home page with search open below Search everything you learn, the policy filters and the sample feed's reference items in the list](./images/search.png)

## Look something up

1. Select **Search everything you learn** at the top of the home page, or press `/`.
2. Type a few words, such as `git undo`.
   The results open below the field and update as you type. Each result shows its source and what it is: a lesson, a card, a quote or a reference item.
3. Select a result to read it beside the list. You can also use the arrow keys to choose a result and press Enter to move to its content.
   Press Escape or click outside the results to close them.

![Search for ratings glance below the field on the home page: the result on the left and The four ratings at a glance with its table and Open in source on the right](./images/search-result.png)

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
It also includes items you open while browsing a source. This list is kept only on the device you use.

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
| An item you marked **Never ask again** | "Never asked again", with **Learn again** |
| A lesson | "Lesson 3 of 12 · Finished", with "Updated", "Next" or "Later" in place of "Finished" |

An item a lesson practises says "Comes with the lesson How a card comes back" until you finish that lesson.
A word you marked shows "Never asked again" once, for both directions.

Below the status of an item you memorize stands **Never ask again**. If you see that you know the item, select it, and it never comes up in your sessions again ([Run a session](../learning/run-a-session.md#never-ask-again)).
For a marked item, **Learn again** stands there instead. It brings the item back with the schedule it had, or as new; one that is overdue is due now.
Both work offline.

![A marked item in Search with the Never asked again status and Learn again button](./images/search-marked.png)

Looking up an item changes nothing about when it comes back; only **Never ask again** and **Learn again** do.
To start over with an item, open it in its source's list ([Browse the items of a source](../sources/browse-items.md#read-an-item)).

## When nothing matches

Search says "Nothing matches your search. Try fewer words or another filter."
Without any source, it says "Add a source to search its items." with **Add something to learn**.

## Make an item a reference item

Whether an item is a reference item is decided by its source, not in the app.
In a feed, a concept gets the policy `reference` (see [the feed format](../authors/feed-format.md)).
A concept's explanation can hold a table, which suits a cheat sheet.
When you write your own notes, you choose the policy per page or per item, as described in [Write notes and concepts](../authors/write-notes-and-concepts.md).

The sample feed has a few reference items, such as **The four ratings at a glance**, so you can try the search field right after adding it.
