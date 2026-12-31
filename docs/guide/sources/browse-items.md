---
type: How-to
title: Browse the items of a source
description: Look through a source in its own order, narrow its list, read the items one after another, and mark many of them at once.
status: draft
tags: [guide, sources, search]
---

# Browse the items of a source

To see what's in one source and which items you know already, open its list. The items are in the order the author wrote them, like the pages of a book.

## Open the list

1. In **Library**, select the source's card.
2. In its panel, find **Items**, below the settings.

The list starts with 50 items. **Show more** adds the next 50. Each row shows the item's name or the beginning of a quote. A word also shows its translation.

At the end of the row, items you memorize are marked **Not started**, **Learning** or **Known**, just as they're counted on the source's card in **Library** ([Statistics](../learning/statistics.md)). Items you marked **Never ask again** say **Never asked again**, and count as **Known**. A row marked **Quote** or **Reference** has no learning state.
A course's lessons stay in the **Lessons** card at the top ([Work through a course](../learning/courses.md)).

## Narrow the list

Type a few words in **Filter**. The list updates as you type without changing the order.
It matches [as Search does](../content/reference-items.md#what-a-search-finds): each word you type matches the start of a word. Capital letters and accents don't matter.

Choose **Not started**, **Learning** or **Known** to see just those items. Their numbers are the source's totals. Once you've marked an item **Never ask again**, there's also **Never asked again**, which shows just those. They're part of **Known**. The number above the rows shows how many match both the text and the state you chose. Under **Known**, it also says how many of them are never asked again.
Choose **All** to include quotes and reference items again. A source with nothing to memorize, such as a book of quotes, has no state choice.

![The vocabulary source's Items list with Filter, learning-state counts and each word's translation](./images/browse-source-items.png)

## Read an item

Select a row. The panel now shows the item as on its card: a concept's explanation with its picture, a word with its translation, example and **Play**, or a quote with its book or podcast.
Below the content is its status, such as "Next review in 8 days", "Came back 3 days ago" or "Never asked again". If the item links to the original, **Open in source** opens it in a new tab.

Use **Previous** and **Next** to read the matches one after another, even past the first 50. Between those buttons stands your place, such as "12 of 384".

![The vocabulary source's panel with the word thorough, its translation and example, Play and where it stands in the list](./images/browse-source-item.png)

Select **Back** or use browser Back to return to the row you opened, with the same filter, state and place in the list.

Below the status of an item you memorize, you can change how it's learned:

- **Never ask again** takes it out of your sessions for good, a word in both directions ([Run a session](../learning/run-a-session.md#never-ask-again)).
- **Learn again** stands there instead for a marked item. It brings the item back with the schedule it had, or as new.
- **Start over** makes an item you've learned or marked new again. notablia asks first, because its schedule is lost for good.

Looking at an item doesn't change when it comes back. Items you open also appear under **Recently opened** in Search. When you step through items, only the ones you stop on for a second are added.

## Mark many items at once

You probably know many words of a long list already. Mark them here instead of waiting until each one comes up:

1. Above the rows, choose **Select items**. The panel now shows only the items you memorize, each with a box.
2. Narrow the list: choose **Not started**, or type "one" in **Filter**.
3. Select the rows you know. To select a range, select its first row, then hold Shift and select its last one. **Select all 312** takes everything that matches, also rows that aren't shown yet.
4. Type the next word, such as "two", and go on. What you selected stays selected.
5. At the top of the panel, which always stays in view, choose **Never ask again**.

![Select items for the vocabulary source: two words are checked, and the top line says 2 selected next to Never ask again and More actions](./images/select-items.png)

The top of the panel then says "You won't be asked 23 items again." Select **Undo** to take it back. It's there until you select the next item or leave this view.

To go through a long list, choose **Not started**, select the words you know among the first 50, and mark them. They leave the list, and the next ones move up.

**More actions** (the three dots) next to it has what else fits your selection:

- **Learn again** takes back the mark of the items that have one. Choose **Never asked again** first to see all of them.
- **Start over** makes the items you've learned or marked new again. notablia asks first and says how many lose their schedule or their mark. This can't be undone.

If your filter hides some of the selected items, a line above the rows says how many. An action changes them too. **Clear selection** starts from nothing.
Going back or closing the panel doesn't lose your selection: **Select items** then shows how many items are selected. It's kept until you use it, clear it or reload the app.

To start over with everything in a source, see [Pause or remove a source](./pause-or-remove.md#start-over-with-a-source).

## With the keyboard

- Use Tab to reach **Filter**, the state choice, **Select items**, the rows and **Show more**. In the state choice use the arrow keys; on a row press Enter or Space to open it.
- When the item's heading or a step button has focus, press Left or Right to step to another item. To scroll the content, use the usual scrolling keys.
- While you select items, Space selects a row, and Shift+Space every row since the last one. Ctrl+Enter, on a Mac Cmd+Enter, does what the button at the top says: **Never ask again** or **Learn again**.
- Screen readers announce the match count when it changes and the name and place of each item you open.

## When nothing shows

- "Nothing matches your filter."? Try fewer words. If you chose a state, choose **All** to look through the other items, too.
- "No items here yet." means that none of the source's items has the state you chose. Choose **All** to see them.
- A course with only lessons has no **Items** part.
- If **Items** says "This version of notablia can't show this source's items yet.", the app doesn't know how to show those items. They'll appear once you have a version that can show them.

## Offline and changes

The list works offline with the sounds and pictures already on the device. So do **Never ask again**, **Learn again** and **Start over**; your other devices follow once both are online.
When progress from another device arrives, the states and counts update. After you accept an update, the list shows the new version. You can keep reading even if the item no longer matches: **Previous** and **Next** continue from its place. The panel returns to the list if the update removes the item or changes it to one the list can't show ([Keep your content up to date](./content-updates.md)).
You can still read a paused source's items ([Pause or remove a source](./pause-or-remove.md)).

How the list works inside is described in [Sources](../../architecture/sources.md#the-list-of-items) and [Search](../../architecture/search.md).
