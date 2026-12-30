---
type: Explanation
title: Home page
description: The one page of the signed-in app, made for a laptop - the bar at the top, Today, the lessons, the library and the progress, and the panel that everything else opens in.
status: draft
tags: [architecture, ui, navigation, today, library]
---

# Home page

The signed-in app is one page.
What to learn next stands at the top, below it the lessons, everything the user learns, and how it is going.
Everything else opens over the page and closes again, so the user never leaves it.
Only sessions and lessons fill the window ([Scheduling](./scheduling.md#sessions), CRS-7).

```mermaid
flowchart LR
    bar["Bar at the top: links, search, Add, account"] --> page
    subgraph page["The page"]
        today["Today"] --> lessons["Lessons"] --> library["Library"] --> progress["Progress"]
    end
    page -->|"a source, its changes, Add, Settings"| panel["Panel over the page"]
    page -->|"Start learning, Learn, a lesson"| full["Fills the window"]
    panel -->|"Learn, a lesson"| full
```

## The frame

| ID | Rule |
| --- | --- |
| HOME-1 | The page has the sections **Today**, **Lessons**, **Library** and **Progress**, in this order. **Lessons** is left out without a course, and **Progress** before the first rating. |
| HOME-2 | The bar at the top stays in view. It holds the wordmark, the links **Today**, **Library** and **Progress**, the search field ([Search](./search.md)), **Add**, and a button with the first letter of the account's email address. A link scrolls to its section, and the one in view is marked with `aria-current`. |
| HOME-3 | The account button opens a menu: the email address, whether the progress is saved (SYNC-11), **Settings**, **Agents and repositories**, **Install** where the browser offers it (APP-2), **Help**, which opens the docs, and **Sign out**. |
| HOME-4 | A source, its changes, the updates, **Add something to learn**, a preview, **Settings**, and **Agents and repositories** open in a **panel** at the right side, over the page, which stays where it was. There is one panel at a time: what opens from a panel replaces its content, with **Back** before its name. **Close**, the Escape key and a click beside the panel close it. |
| HOME-5 | Opening new panel content adds one entry to the browser's history. Browser Back does what **Back** does and closes the panel from its first content. **Previous** and **Next** change the item within the same content, without adding an entry (SRC-37). |
| HOME-6 | The panel takes the focus with its heading and keeps it inside. Once it closes, the focus returns to what opened it or, when that is gone, to the heading of its section. A notice about what happened in it, such as "Hokusai was removed.", shows at the top of **Library**. |

**Why one page:** the five destinations the app had before each held little, and what belongs together was apart: the next lesson, its course and how far the user is in it stood on three screens.
On a laptop there is room for all of it.

**Why a panel and not pages:** a source or a setting is looked at for a moment.
The page behind the panel shows where the user is, and closing it needs no way back.

## Today

| ID | Rule |
| --- | --- |
| HOME-7 | **Today** shows the date and two cards next to each other: **Your cards** and the next lesson (CRS-14). Without a next lesson, **Your cards** has the whole width. |
| HOME-8 | **Your cards** shows the mixed plan (SCH-8): how many cards wait ("25 cards for today") and what they are ("12 to review, 10 new and 3 quotes"). **Start learning** stands directly below the counts and is the first action in the card, also with Tab. It starts a mixed session. So does Enter while no button, link or field has the focus. Below it stand the sources with cards in the mixed plan (HOME-22). |
| HOME-9 | With nothing left, **Your cards** says "Done for today", or "Nothing to learn right now" on a day without an answer yet, and when the next review comes (SCH-13), without **Start learning**. When every source is paused, it says so (SRC-26). |
| HOME-10 | Below them stand lines for what waits: new sources from agents (HOST-19) and updates (UPD-19), and above them what has failed for more than a day (SYNC-14). |
| HOME-22 | Below **Start learning**, **Your cards** lists sources with cards in the mixed plan, with their numbers and titles, largest first. It shows the first five and opens the rest with **Show all 22 sources**, using the total number. A longer list doesn't stretch the next lesson's picture. Each source's line has **Learn**, a secondary action that starts a session of that source alone (SCH-19). Its accessible name includes the visible label and the source's title, such as "Learn English vocabulary". A session of one source can include more new items than the line shows: the line counts only that source's turn in the mixed plan (SCH-20). A source without a line can still have **Learn** in its panel (SRC-27). |

## Lessons

| ID | Rule |
| --- | --- |
| HOME-11 | **Lessons** shows one course as a row of its lessons in order: each with its number or its state as an icon, its unit, its title, and "Finished", "Updated", "Next" or "Later". Finished, updated and next lessons open (CRS-11). The row starts with the lesson before the next one, scrolls sideways, and has buttons for earlier and later lessons. It says how many lessons are finished. |
| HOME-12 | It starts with the course of CRS-14 or, when every course is finished or paused, the one added last. With several courses, each can be chosen by its title. |

## Library

| ID | Rule |
| --- | --- |
| HOME-13 | **Library** shows each source as a card, in the order they were added: its sort, its title, a bar with its items known, learning and not started (STAT-11), "3 of 12 lessons" for a course, and "412 of 1,240 known, 96 learning". Labels say "13 today" for its share of the mixed plan (HOME-8), "Update" and "Paused". A card opens the source's panel (SRC-27). |
| HOME-14 | A source's sort is **Course** when it has lessons, otherwise what most of its items are: **Vocabulary** for words, **Quotes** for quotes, **Notes** for everything else. With at least two sorts, a choice above the cards shows one of them. |
| HOME-15 | The last card is **Add something to learn**, which opens the same panel as **Add** in the bar ([Sources](./sources.md)). |

## Progress

| ID | Rule |
| --- | --- |
| HOME-16 | **Progress** shows what was remembered, the last 30 days and the reviews coming up next to each other ([Statistics](./statistics.md)). It is read after **Today** and **Library** show, so it never holds them up. |

## The first day

| ID | Rule |
| --- | --- |
| HOME-17 | Without a source, the page asks "What do you want to learn?". It lists notablia's own feeds (CF-1) with **Add**, and the ways to bring something of one's own: an agent, a file or an address. When a source from an agent waits, its line stands above. |

## Laptop only

| ID | Rule |
| --- | --- |
| HOME-18 | notablia is made for the browser on a laptop or a desktop, in a window at least 1,024 pixels wide. Nothing is designed or tested for phones and tablets. |
| HOME-19 | In a narrower window, or enlarged in the browser, cards stand below each other instead of side by side, and nothing is cut off or scrolls sideways except the row of lessons and a diagram (DIA-1). |
| HOME-20 | Buttons that have a key show it, such as **Start learning** with Enter and the ratings with 1 to 4. |
| HOME-21 | A session or a lesson fills the window. At the top stand the button that leaves it, a bar of what is done, and what is left or which lesson it is. Below is one card, up to 896 pixels wide and with larger text, and right below the card its buttons. A lesson's picture stands beside its text (CRS-7). |
| HOME-23 | The header of a session of one source shows the source's title. It hides the title before the user answers a quote question (QUO-4), and keeps its space so nothing moves when the title comes back. |

**Why no phones (HOME-18):** each screen was built for the phone first and looked empty and lost on the laptop, where the owner learns.
Making one of the two good comes first. What learning needs, such as the schedulers, sync and offline use, doesn't depend on the screen, so phones can come back.

**Why the card is as wide as that (HOME-21):** the rest of the window stays empty on purpose, so nothing competes with the one thing to recall, and lines stay short enough to read.

**Why narrow windows still work (HOME-19):** a page enlarged to 400% is as narrow as a phone's, and people who need large text rely on it (WCAG 2.2, 1.4.10).

## How the rules are checked

- Unit tests of the app check the numbers per source (HOME-8), the texts with nothing left (HOME-9), the sort of a source (HOME-14), the course shown (HOME-12), what the panel does to the history and the focus (HOME-4 to HOME-6), and the first day (HOME-17).
- Stories show the bar, the panel, each section and the page in all their states, in both themes at 1,280 pixels, and check that nothing but the row of lessons and a diagram is cut off or scrolls sideways at 1,024 and 320 pixels (HOME-19). Stories show **Learn** beside the counts in **Your cards**, and the source title in the session header with and without an unanswered quote question (HOME-22, HOME-23).
- End-to-end tests go through the page against the local stack: add a source, learn, accept an update, change a setting and remove a source. With two sources, Enter starts a mixed session and each **Learn** starts only its own source without changing the mixed counts before an answer (HOME-22).
- A browser test checks that hiding the source title before a quote answer and showing it afterwards doesn't move the card or the other header controls (HOME-23).

## Trade-offs

- **The page is long.** Progress lies below the fold. The links in the bar reach it, and it is the part looked at least often.
- **The app reads more at its start** than a screen with three numbers needed. What is below the fold follows later (HOME-16).
- **People who install notablia on a phone get a page that works there but isn't made for it.**

## Not chosen

| Option | Why not |
| --- | --- |
| The five destinations with wider screens | Each would still hold little, and the user would still have to know what is where. |
| A dashboard the user arranges | It is a second app to build and to learn. The order of the day is the same for everyone. |
| A page for each source | Coming back from it means finding the place again. |
| A separate design for phones at the same time | Every change would be designed, tested and photographed twice, while the owner uses the laptop. |
