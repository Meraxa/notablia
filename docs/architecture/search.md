---
type: Explanation
title: Search
description: How the app searches the items on the device - what matches, in which order results come, what an opened result shows, and the history of recently opened items.
status: draft
tags: [architecture, search, offline]
---

# Search

Search finds every item the app learns, whatever its policy, whatever its source.
It reads only the local database, so it works offline like the rest of learning ([Device data](./device-data.md), DEV-1).
The field in the bar searches across sources (HOME-2). The `/` key brings focus to it.
[Reference items](../guide/content/reference-items.md) in the user guide describes what users see.

The list of a source's items ([Sources](./sources.md#the-list-of-items)) also includes its reference items.
Search and that list share normalization, matching, row headlines, page size and the component that shows the opened item's content and status text.
Search uses a choice of results beside the detail; the source list uses rows that open a panel detail. It keeps feed order instead of SEARCH-5 and shows the item's state at the end of its row and, for a word, its translation (SRC-29). Each view owns its navigation and any view-specific actions.

## What is searched

Each item the app learns (KIND-5) has a name, which results are sorted by, and searchable text:

| Kind | Name | Searchable text |
| --- | --- | --- |
| `concept` | `term` | `term`, each entry of `accept`, the plain text of `body`, the source's title |
| `vocab` | `word` | `word`, `translation`, each entry of `accept`, the plain text of `example`, `exampleTranslation` and `note`, the source's title |
| `quote` | `work.title` | the plain text of `text`, `work.title`, `work.author`, the plain text of `note`, the source's title |
| `command` | `task` | `task`, `command`, each entry of `accept`, the plain text of `note`, the source's title |
| `list` | `title` | `title`, each entry's `text` and `detail`, the plain text of `note`, the source's title |
| `comparison` | `title` | `title`, `sides`, each statement's `text`, the plain text of `note`, the source's title |
| `diagram` | `title` | `title`, `boxes`, each arrow's `text`, the plain text of `note`, the source's title |
| `lesson` | `title` | `title`, `unit`, the plain text of each text step's `body`, the source's title |

The plain text of a Markdown field is its text without Markdown syntax, so `**git**` is found as `git` and a table's cells as words.
Each kind's module in the app (`apps/web/src/kinds/`) gives its name, its searchable text and how it looks as a result (KIND-2).
The list of a source's items is built from the same modules, so an item is named and searched the same way in both.

## Rules

### Matching

| ID | Rule |
| --- | --- |
| SEARCH-1 | Search covers every item on the device that the app learns (KIND-5), of every policy. Items of a kind or policy the running app doesn't know are left out. |
| SEARCH-2 | A query and an item's text are compared after Unicode NFD, removing combining marks, and lowercasing, so case and accents don't matter. |
| SEARCH-3 | A query is split into words at every character that isn't a letter or a digit. An item matches when each word of the query is the start of a word of its searchable text. An empty query matches every item. |
| SEARCH-4 | The policy filter is **All**, **Lessons**, **Cards**, **Quotes** or **Reference**, named for what each policy's items are. Anything but **All** keeps only items of that policy: **Lessons** `study`, **Cards** `memorize`, **Quotes** `resurface`, which only quotes have, and **Reference** `reference`. **Lessons** shows only when the user has a course. |
| SEARCH-5 | Results whose name matches the whole query come first, then the other matches. Within each group, results are sorted by name, then by feed and item ID, with `Intl.Collator` for English, ignoring case and accents. |
| SEARCH-6 | Results update as the user types. For 10,000 items, the results of a keystroke show within 100 ms on a slow laptop (DEV-16). |
| SEARCH-7 | A result list shows 50 results; **Show more** adds 50. The number of results is announced to screen readers when it changes ("12 items", "Nothing matches your search."). |

### Before a query

| ID | Rule |
| --- | --- |
| SEARCH-8 | Focusing the field opens the results below it, over the page. With an empty query and the filter **All**, the list shows **Recently opened**: the history (SEARCH-12), newest first. When the history is empty, it shows a hint and the reference items from A to Z. |
| SEARCH-9 | The filter stands above the list. With an empty query and any filter but **All**, the list shows every item of that policy, sorted by SEARCH-5. |
| SEARCH-10 | Without any source on the device, the results say "Add a source to search its items." and offer **Add**, which opens the panel **Add something to learn** ([Sources](./sources.md)). |

### Results

| ID | Rule |
| --- | --- |
| SEARCH-11 | The results show the list on the left and the chosen result on the right. Each result in the list shows the item's name or, for a quote, its first line, with the source's title and what the item is, in the filter's words: "Lesson", "Card", "Quote" or "Reference" (SEARCH-4). The first result is chosen by default. A click chooses a result, and the Up and Down arrow keys choose another while focus stays in the field. The chosen result shows its content as on its card, its status (SEARCH-13), **Never ask again** or **Learn again** for an item to memorize (SCH-31), and **Open in source**. A chosen lesson shows its title, its unit and its status, with **Open lesson** while it is finished or next (CRS-11), instead of its steps. |
| SEARCH-12 | A result counts as opened when the user clicks it, presses Enter, or stays on it for a second after the arrow keys chose it. The first result, which is chosen by itself, doesn't count. Opening a result records it in the device's search history with the time. Opening an item in a source's list can write to the same history (SRC-38). It keeps the 10 most recently opened items, each once. An item that is no longer on the device drops out of it. The list doesn't reorder while it is shown; it shows the new order the next time it appears. |
| SEARCH-13 | An opened item shows one line of status from its policy. An item marked **Never ask again** (SCH-26) shows "Never asked again" instead, a word once for both directions, with **Learn again** (SCH-31). **Memorize:** "New, not learned yet" without a card; "Due now" when its card is due (SCH-5); otherwise when it is due, in the words of SCH-13 ("Next review in 10 min", "Next review tomorrow", "Next review in 8 days"). A word shows one such line for each direction, with its name: "English to German: Next review in 8 days", "German to English: New, not learned yet". **Resurface:** "Hasn't come back yet" without a resurface event; otherwise when it was last shown, by learning day ("Came back today", "Came back yesterday", "Came back 3 days ago"). **Reference:** "For reference, never in sessions". **Study:** "Lesson 3 of 12" with "Finished", "Updated", "Next" or "Later" (CRS-2, CRS-12). A memorize or resurface item gated by a lesson (CRS-4): "Comes with the lesson How a card comes back". |
| SEARCH-14 | Choosing a result, searching and closing the results record no learning event and change no card, draw or count. Only **Never ask again** and **Learn again** do (SCH-31). |
| SEARCH-15 | Escape closes the results. The query, the filter and the chosen result stay when the results close and reopen, until the app is closed. |

**Why prefix matching, without typo tolerance:** results are predictable, `git` never finds "digit", and no search library or index has to be kept in sync with the items.
A personal collection of a few thousand items is searched fast enough by checking each one (SEARCH-6).

**Why the history stays on the device:** it is a convenience, not learning progress.
Syncing it would add a table and sync work for a list that is quickly rebuilt.

**Why the list doesn't reorder while it is shown (SEARCH-12):** opening the third recent item would otherwise move it to the top while the user browses.

## Storage

- The device keeps the history in its `searchHistory` table ([Device data](./device-data.md)). It is not an event (DEV-12) and is never sent to the account.
- Signing out deletes it with everything else (ACC-10).
- Search and the source list share searchable words in memory. An entry is made when a view first needs it, and rebuilt only if the item's searchable text or its source's title changes (DEV-6). Opening one source doesn't prepare entries for the others. Nothing is stored for it.

## How the rules are checked

- Unit tests of the app check matching and normalization (SEARCH-2, SEARCH-3), the filter (SEARCH-4), the order (SEARCH-5), the lists before a query (SEARCH-8, SEARCH-9), the history (SEARCH-12), each status line, also "Never asked again" for a marked word (SEARCH-13, SCH-31), and that unknown kinds and policies are left out (SEARCH-1).
- A unit test searches 10,000 generated items and checks the time of one query (SEARCH-6).
- Ladle stories show the search field and its results in every state in both themes. Axe and keyboard checks cover the announced count, choosing a result without moving focus out of the field, and closing with Escape (SEARCH-7, SEARCH-11, SEARCH-15).
- An end-to-end test adds the sample feed, goes offline, searches for a reference item, opens it, and finds it under **Recently opened** after a restart (SEARCH-8, SEARCH-11, SEARCH-12, DEV-1).
- The source panel's tests check the shared matching and history, including openings from both views (SRC-30, SRC-38).

## Not chosen

| Option | Why not |
| --- | --- |
| Full-text search in PostgreSQL through the Data API | Search would need a connection, and offline is how notablia is used. |
| A search library with fuzzy matching, such as MiniSearch | Typo tolerance finds surprising results, and its index has to be rebuilt or stored with every download. Can be revisited if collections grow. |
| A substring match | `git` would find "digit", `it` almost everything. |
| A page of its own for an opened item | Long tables fit beside the results list, which stays in view as the user chooses another item. |
| Changing an item's policy in the app | The source decides the policy ([Item kinds](./item-kinds.md#policies)). A personal override touches scheduling and sync and is its own feature. |
