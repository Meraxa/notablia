---
type: How-to
title: Browse the items of a source
description: Look through a source in its own order, narrow its list and read the items one after another.
status: draft
tags: [guide, sources, search]
---

# Browse the items of a source

To see what's in one source and which items you know already, open its list. The items are in the order the author wrote them, like the pages of a book.

## Open the list

1. In **Library**, select the source's card.
2. In its panel, find **Items**, below the settings.

The list starts with 50 items. **Show more** adds the next 50. Each row shows the item's name or the beginning of a quote. A word also shows its translation.

At the end of the row, items you memorize are marked **Not started**, **Learning** or **Known**, just as they're counted on the source's card in **Library** ([Statistics](../learning/statistics.md)). Items you marked **Never ask again** count as **Known**. A row marked **Quote** or **Reference** has no learning state.
A course's lessons stay in the **Lessons** card at the top ([Work through a course](../learning/courses.md)).

## Narrow the list

Type a few words in **Filter**. The list updates as you type without changing the order.
It matches [as Search does](../content/reference-items.md#what-a-search-finds): each word you type matches the start of a word. Capital letters and accents don't matter.

Choose **Not started**, **Learning** or **Known** to see just those items. Their numbers are the source's totals. The number above the rows shows how many match both the text and the state you chose.
Choose **All** to include quotes and reference items again. A source with nothing to memorize, such as a book of quotes, has no state choice.

![The vocabulary source's Items list with Filter, learning-state counts and each word's translation](./images/browse-source-items.png)

## Read an item

Select a row. The panel now shows the item as on its card: a concept's explanation with its picture, a word with its translation, example and **Play**, or a quote with its book or podcast.
Below the content is its status, such as "Next review in 8 days", "Came back 3 days ago" or "Never asked again". To learn a marked item again, look it up in [Search](../content/reference-items.md). If the item links to the original, **Open in source** opens it in a new tab.

Use **Previous** and **Next** to read the matches one after another, even past the first 50. Between those buttons stands your place, such as "12 of 384".

![The vocabulary source's panel with the word thorough, its translation and example, Play and where it stands in the list](./images/browse-source-item.png)

Select **Back** or use browser Back to return to the row you opened, with the same filter, state and place in the list.

Looking at an item doesn't change when it comes back. Items you open also appear under **Recently opened** in Search. When you step through items, only the ones you stop on for a second are added.

## With the keyboard

- Use Tab to reach **Filter**, the state choice, the rows and **Show more**. In the state choice use the arrow keys; on a row press Enter or Space to open it.
- When the item's heading or a step button has focus, press Left or Right to step to another item. To scroll the content, use the usual scrolling keys.
- Screen readers announce the match count when it changes and the name and place of each item you open.

## When nothing shows

- "Nothing matches your filter."? Try fewer words. If you chose a state, choose **All** to look through the other items, too.
- "No items here yet." means that none of the source's items has the state you chose. Choose **All** to see them.
- A course with only lessons has no **Items** part.
- If **Items** says "This version of notablia can't show this source's items yet.", the app doesn't know how to show those items. They'll appear once you have a version that can show them.

## Offline and changes

The list works offline with the sounds and pictures already on the device.
When progress from another device arrives, the states and counts update. After you accept an update, the list shows the new version. You can keep reading even if the item no longer matches: **Previous** and **Next** continue from its place. The panel returns to the list if the update removes the item or changes it to one the list can't show ([Keep your content up to date](./content-updates.md)).
You can still read a paused source's items ([Pause or remove a source](./pause-or-remove.md)).

How the list works inside is described in [Sources](../../architecture/sources.md#the-list-of-items) and [Search](../../architecture/search.md).
