---
type: Explanation
title: Statistics
description: How Progress and Library count what was remembered, the history, the forecast, known items and quotes from the events and cards on the device.
status: draft
tags: [architecture, statistics, offline, charts]
---

# Statistics

**Progress** on the home page shows what the user remembered, how much they learned and what is coming up. **Library** shows how far they are in each source.
The device computes these numbers from its learning events and cards ([Device data](./device-data.md)).
Nothing is recorded for it, and nothing about it reaches the backend.
[Statistics](../guide/learning/statistics.md) in the user guide describes what users see.

The calculations live in `@notablia/scheduler` (`packages/scheduler/`), next to the learning days and the cards they build on.

## Rules

### The Progress section

| ID | Rule |
| --- | --- |
| STAT-1 | **Progress** is the last section of the home page (HOME-16). It reads only the local database after **Today** and **Library** show, so it works offline (DEV-1) and never holds them up. It follows changes on the device, such as reviews fetched from another one (SYNC-6). |
| STAT-2 | **Progress** shows **Remembered**, **Last 30 days** and **Coming up** side by side. The quotes stand in **Last 30 days** when there is feedback on one (STAT-12). Before the first rating the section is left out (HOME-1). |
| STAT-3 | "The last 30 days" are today's learning day (SCH-4) and the 29 before it. An event belongs to the learning day on which it was answered, by the offset from UTC it carries (DEV-13), so a day's numbers don't change when the user travels. |
| STAT-4 | Remembered, History and Quotes count every rating and every feedback on quotes on the device, also those of paused sources and of removed sources whose progress is kept (SRC-23). Removing a hosted source deletes its events (HOST-14), so they leave the numbers. |
| STAT-15 | Marking, taking back and starting over change no past day: what was rated before stays in **Last 30 days** (STAT-7), and the recalls among it in **Remembered** (STAT-5). They change what an item is now, so **Coming up** (STAT-8) and the counts by source (STAT-10) follow at once. |

### Remembered

| ID | Rule |
| --- | --- |
| STAT-5 | A rating is a **recall** when it is the skill's first rating on its learning day and the skill was already rated on an earlier one, counted since the skill's last reset (UPD-11). A recall is remembered unless its rating is Again. |
| STAT-6 | Remembered shows the share of the last 30 days' recalls that were remembered, in whole percent, with "You remembered 193 of 212 cards when they came back in the last 30 days. notablia aims for about 90%." With fewer than 20 recalls, it shows no share but "Not enough reviews yet. Your share shows after 20 cards have come back, 7 so far." |

**Why only recalls:** a card's first rating shows what the user knew before, and ratings within a day show that they still remember after minutes.
Only a card that comes back on a later day tests what FSRS aims at, the desired retention of 0.9 ([Scheduling](./scheduling.md#fsrs-settings)).

**Why at least 20:** with 5 recalls, a single Again moves the share by 20 points.

### History and forecast

| ID | Rule |
| --- | --- |
| STAT-7 | **Last 30 days** shows the cards of each of the last 30 days as bars: ratings and feedback on quotes, each time a card came up, as a session counts them (SCH-17), and the exercises of finished lessons (CRS-5). A mark (SCH-25) is no card and isn't counted. Above the bars it says "833 cards on 26 days." Without a card in the 30 days it says "No cards in the last 30 days." and shows no bars. |
| STAT-8 | Forecast shows how many cards come due on each of the 14 learning days after today (SCH-5), as bars. It counts the rated cards of items in the user's sources, each once, on the day it is due now. Items of paused sources (SRC-21), items a source no longer holds (UPD-16) and marked items (SCH-26) are left out. |
| STAT-9 | Above the forecast's bars it says "21 cards tomorrow, 141 in the next 7 days." and below them "New items, and cards you forget, come on top." Without a card due in the 14 days it says "No reviews due in the next 14 days." and shows no bars. |

**Why the forecast starts tomorrow:** the cards due today, overdue ones included, are Today's count (SCH-8).

**Why each card once:** when a card comes back a second time depends on the rating it gets the first time.

### By source

| ID | Rule |
| --- | --- |
| STAT-10 | The counts use the memorize items of each source's accepted version. An item is **known** when it is marked (SCH-26), whatever its card and also without one, or when its card is in review and at least 21 days lie between its last review and its due time; **learning** when it has any other rated card; and **not started** otherwise, also while it waits for its lesson (CRS-4). A word counts once: it is known when both its directions are known or marked, and learning when either has a rated card and they aren't both known or marked. |
| STAT-11 | Each source with memorize items shows "96 known", "210 learning" and "248 not started" on its card in **Library**, with a bar with a part for each (HOME-13). Paused sources count too. **Progress** shows the totals across all sources next to **Remembered**. Without a source with memorize items, these totals are left out. |

**Why 21 days:** it is where Anki draws the line between young and mature cards, so the word means the same to people who know Anki.
An item stays known while it is overdue: only a rating changes it.
A marked item is known whatever its card says: the user said so (SCH-25), and taking it back returns it to what its card says.

### Quotes

| ID | Rule |
| --- | --- |
| STAT-12 | Quotes shows how many quotes came back in the last 30 days, counting each feedback (RES-6), and how often the user chose **More often** and **Less often**. Without a feedback in the last 30 days, the card is left out. |

### Charts

| ID | Rule |
| --- | --- |
| STAT-13 | In a bar chart, the highest bar fills the height, and a line at its top carries its number. A day without cards has no bar, and one with few still shows one. The first and the last day are named below the chart. |
| STAT-14 | Screen readers get each chart as a list of its days with their numbers, instead of the bars. Colors never carry a meaning alone: the parts of a source's bar stand in the order of the numbers above it, each with a marker in its color. |

Charts are SVG drawn by the app's own components, without a chart library.
Bar heights and widths are attributes of the SVG's shapes, because components set no inline `style` (DS-3).

## How the rules are checked

- Unit tests in `packages/scheduler` check each number from events and cards with a fixed clock: the days around 4:00 and across time zones (STAT-3), what counts as a recall, also after a reset (STAT-5), the history without marks (STAT-7), the forecast without marked items (STAT-8), the 21-day line, with a marked item that has no card and a marked word (STAT-10) and the quotes (STAT-12).
- Unit tests in `packages/scheduler` check that the history and the recalls of past days are the same before and after a start over (STAT-15).
- Unit tests of the app check that the forecast leaves out paused sources and removed items (STAT-8), the texts and which parts are left out in **Progress** (STAT-2, STAT-6, STAT-9, STAT-12), the counts in **Library** and their totals in **Progress** (STAT-11), and that a chart's days are there for screen readers (STAT-14). Stories show the home page after months, in the first days and before the first session.
- An end-to-end test runs a session and finds its cards in the history, the forecast and the source's numbers, also offline (STAT-1, STAT-7, STAT-8, STAT-10).

## Trade-offs

- **Numbers can grow afterwards.** Reviews made offline on another device join their day once they are synced.
- **The forecast is a lower bound.** New items, forgotten cards and lessons add to it.
- **A word can move by a day.** When both its directions are due on one day, the forecast counts both, but one waits for the next (VOC-3).
- **Removing a hosted source changes the past.** Its progress is deleted for good, and the numbers with it.

## Not chosen

| Option | Why not |
| --- | --- |
| Time spent learning | An event's shown and answered times include every pause with a card open, so any total would rest on a guessed cut-off. |
| Statistics on the backend | The device has every event, and learning never waits for the network (DEV-1). |
| Storing daily totals | They would have to be corrected whenever events arrive late or a source is removed. Counting the events is fast enough. |
| Replaying FSRS to find reviews | It would tell apart cards in learning steps that waited overnight, at the cost of replaying every card's log. The first rating of a later day tests memory either way. |
| A forecast that simulates ratings and new items | It would show a guess with the look of a fact. |
| A chart library | Two bar charts and a divided bar don't justify the download, and its styling would go around the tokens. |
