---
type: Explanation
title: Scheduling
description: How FSRS schedules memorize items, how quotes resurface, what a rating does, when a learning day starts, how a session is put together, how an item is set aside as never asked again, and how it starts over.
status: draft
tags: [architecture, scheduling, fsrs, sessions]
---

# Scheduling

notablia schedules memorize items with FSRS, a spaced-repetition algorithm that predicts when you are about to forget something.
Quotes don't have to be recalled: they resurface now and then, drawn at random each day.
Scheduling runs on the device, so learning works offline ([Technology stack](./stack.md)).
[Your first session](../guide/getting-started/your-first-session.md), [Answer exercises and rate yourself](../guide/learning/answer-and-rate.md), [Today on your home page](../guide/learning/home-page.md#today), [Run a session](../guide/learning/run-a-session.md), with [Never ask again](../guide/learning/run-a-session.md#never-ask-again), and [Resurfacing quotes](../guide/content/resurfacing-quotes.md) describe what users see.

The schedulers live in the package `@notablia/scheduler` (`packages/scheduler/`), plain TypeScript around [`ts-fsrs`](https://github.com/open-spaced-repetition/ts-fsrs), with no AWS code and no browser APIs.

## Skills and cards

Progress is tracked per **skill**: an item plus a direction or exercise family ([Vision](../vision.md#core-concepts)).
A concept has one skill, `recall`: knowing what the term means, and later also naming it from its explanation.
Its ID is `<feed ID>/<item ID>/recall`.
Commands, lists, comparisons and diagrams have the same one skill, however they are practised ([Exercises](./exercises.md), [Diagrams](./diagrams.md)).
A word has two, `understand` and `produce`, one per direction; [Vocabulary](./vocabulary.md) describes how they take turns and how each is practised.
A quote has one skill, `resurface`: reading it again. It has no card; [Resurfacing](#resurfacing) describes how it comes back.
A lesson has one skill, `study`, without a card; [Courses and lessons](./courses.md) describes how lessons come in order and hand their items to the schedulers.

Each memorize skill has a **card**: the FSRS state that says when it is due (state, due time, stability, difficulty, repetitions, lapses, last review, learning step). Its card ID is the skill ID.
A skill without a card is **new**.

The rules on this page cover the items of the sources the user has and hasn't paused: a paused source's items are left out of sessions, counts, new items and the draw of quotes (SRC-21), and so are items a source no longer holds (UPD-16) and items the user marked (SCH-26).

## FSRS settings

| Setting | Value | Why |
| --- | --- | --- |
| Model | FSRS-7, `ts-fsrs` 6 | The model `ts-fsrs` 6 uses by default. It is named, because the review log replays with it (SCH-16). |
| Parameters | `ts-fsrs` defaults | Personal parameters need a few hundred reviews first. Optimizing them can come later. |
| Desired retention | 0.9 | FSRS's default: you remember about 9 in 10 items when they come back. |
| Learning steps | 1 min, 10 min | A new card comes back in the same session: Again in 1 min, Hard in about 6 min, Good in 10 min, then Good again moves it to review. Easy moves it to review at once. |
| Model override | Off | FSRS-7 may otherwise skip the learning steps for a new card and schedule Good in days, so the first session would show each card once. |
| Relearning steps | 10 min | A forgotten card comes back in the same session once. |
| Maximum interval | 36,500 days | `ts-fsrs` default |
| Fuzz | On | Cards learned together spread out over neighbouring days. Fuzz is seeded with the skill ID and the number of reviews, so a replay fuzzes alike. |

## Rules

### Ratings

| ID | Rule |
| --- | --- |
| SCH-1 | After a card is turned over, the user rates it with **Again**, **Hard**, **Good** or **Easy**, the FSRS grades 1 to 4. The keys 1 to 4 do the same. |
| SCH-2 | Each rating button shows when the card would come back with that rating, from the card's current state: under an hour in minutes ("1 min", "10 min"), under a day in hours ("3 h"), under 31 days in days ("4 d"), under a year in months ("2 mo"), then in years ("1.5 y"). Values are rounded to whole units, except years, which have one decimal. |
| SCH-3 | A rating is final. There is no undo. |

The scheduler gives each interval as an amount and a unit; the app words it from its message catalogue ([Design system](./design-system.md)).

### Days

| ID | Rule |
| --- | --- |
| SCH-4 | A learning day starts at 4:00 in the device's time zone. Before 4:00, the previous day continues. |
| SCH-5 | A card in learning or relearning is due when its due time has passed. A card in review is due on the learning day of its due time, from that day's 4:00. |

**Why 4:00:** a session after midnight still counts towards the evening's day, and doesn't start a new day with a new batch of new items.

### New items

| ID | Rule |
| --- | --- |
| SCH-6 | In mixed sessions, sources take turns with new items: the next one comes from the source that introduced the fewest that learning day, and from the one added first when several are equal. Within a source, new items come in feed order in every session; the second directions of words come in between (VOC-4). An item that a lesson practises is gated until that lesson is finished (CRS-4). Marked items are passed over (SCH-26). |
| SCH-7 | **New items per day** is one limit per learning day over all sources: 10 unless the user changes it ([Settings](./settings.md)). Finishing a lesson (CRS-6) or asking for extra items in a session of one source (SCH-21) can take the total above it. An item counts as introduced when it is first rated, or first rated after a reset (UPD-11), on any device whose events this one has fetched ([Sync](./sync.md)); each direction of a word counts as one (VOC-1). Quotes are not new items: they come through the daily draw (RES-1). The first rating of a marked skill is no introduction, whenever it was rated (SCH-27). |

**Why sources take turns:** a vocabulary list holds thousands of words.
In the order they were added, every source added after it would wait for months.

### Sessions

| ID | Rule |
| --- | --- |
| SCH-8 | **Your cards** in **Today** shows the mixed plan: how many cards are due ("12 to review"), how many new items are left for today ("10 new") and, when the user has quotes, how many of today's quotes are left ("3 quotes"). It never counts extra new items (SCH-21) or marked items (SCH-26). With none of them, it says "Done for today" if the user has answered that day, or "Nothing to learn right now" otherwise, and when the next card is due. There is no **Start learning** button (HOME-9). When a lesson is next, its card stands beside **Your cards** (CRS-14 to CRS-16). |
| SCH-9 | **Start learning** is the default. It starts a mixed session that draws from every source's due cards, today's remaining new items and today's remaining quotes. Any session shows at most **Cards per session** cards: 20 unless the user changes the setting ([Settings](./settings.md)). |
| SCH-17 | Every card the session shows counts towards its size: a card that comes back in its learning steps counts each time, and so does a quote. A card that is marked **Never ask again** doesn't (SCH-25). |
| SCH-10 | A session shows due learning and relearning cards first, as soon as they are due. Otherwise it alternates: two review cards, then one new item, while both are left. After every four of these cards, it shows one of today's quotes, while quotes are left. When only quotes are left, they come one after another. Review cards come in order of due time, the most overdue first. Of a word's two directions, only one comes up on a day (VOC-3). |
| SCH-11 | When only learning or relearning cards are left and none is due yet, the session shows the one due soonest if it is due within 20 minutes. Otherwise the session is done. |
| SCH-12 | The session shows how many cards are left: the cards still to come before the session reaches its size, or fewer when less is left to learn today. |
| SCH-13 | When any session is done, the app shows how many cards the user went through, unless none were shown, and offers **Back to the home page**. After a mixed session, if nothing is left for today, it says "Done for today", or "Nothing to learn right now" on a day without an answer, which a mark isn't (HOME-9, SCH-25), and when the next card is due ("Next review in 10 min", "Next review tomorrow", "Next review in 3 days"). If the mixed session reached its size and more is left, it says how much is left ("12 more are waiting today.") and offers **Keep going**. For one source, see SCH-23. |
| SCH-18 | **Keep going** starts another round under the same rules, of the same size. A mixed session stays mixed. A session of one source stays in that source and keeps only the unused part of a batch of extra new items, if any (SCH-22). |
| SCH-14 | **End session** returns to the home page at any time. Every rating, every quote's feedback and every mark made so far is kept. |

**Why SCH-10:** reviews and new items take turns, so a session that ends early still has some of each.
Quotes come between them as a pause from recalling, and never push a due card out of a session: a session that reaches its size before the quotes are through leaves them for the next one.

**Why a number of cards, not a time limit:** a session of 20 cards is easy to finish on a short ride, and the count at the top shows how far it is.
A timer would cut cards off in the middle, or make the user hurry.

### Learn one source

| ID | Rule |
| --- | --- |
| SCH-19 | **Learn** starts a session of one source (HOME-22, SRC-27). It takes only that source's due cards, new items and quotes still left from today's draw across all sources (RES-1, RES-7). It doesn't draw more quotes. Quote questions can still use works from other sources (QUO-2, QUO-5). Size, order and counting are the same as in a mixed session (SCH-9 to SCH-12, SCH-17). Gated items (CRS-4), reference items (KIND-8), paused sources (SRC-21), word directions that must wait (VOC-3) and marked items (SCH-26) stay out. |
| SCH-20 | A session of one source can use all of the shared daily limit still left, not just that source's turn in the mixed plan (SCH-6, SCH-7). If 4 of 10 are introduced, all 6 left can come from that source. Other sources then have fewer new items that day. |
| SCH-21 | The source's panel and the done screen of a session of one source offer extra new items when the shared limit is used up, including at a setting of 0, and the source has nothing else to learn now. No due card, quote from today's draw, new item within the limit, or learning or relearning card due within 20 minutes (SCH-11) is left. A later card doesn't hold back the offer. At least one new item must be eligible today: nothing gated, for reference, held back by VOC-3 or marked (SCH-26) counts. The button says **Learn 10 more new words**, or the number left if lower. It says "words" for **Vocabulary** sources (HOME-14) and "items" otherwise, with "word" or "item" for one. |
| SCH-22 | Selecting the offer checks what is ready now. If a normal round is available, it starts without extra items; otherwise it takes up to the number offered if the offer still applies, or shows the updated state. Extra items come in the usual order (SCH-6, VOC-4). Only that round and its **Keep going** use the batch. Nothing about the batch is stored: leaving drops the unused part, and **Keep going** after 4:00 plans the new day without it; a round already running keeps its cards (DEV-7). The first ratings count as introductions (SCH-7), so mixed sessions offer no more new items that day. A new item that is marked doesn't use up the batch, and one marked after it was rated gives its place back (SCH-27). The setting doesn't change. When the batch is used up, the done screen may offer another (SCH-21), but each batch needs a fresh choice. |
| SCH-23 | The done screen names the source and first says what is left in it. If more is ready, including learning or relearning cards due within 20 minutes, it says "3 more are ready in this source." and offers **Keep going**. An extra offer (SCH-21) says "Today's new items are used up. Extra ones add more to your reviews." With neither, it says "Nothing else is ready in this source." and gives the source's next review if there is one. Below that, it says "5 cards are waiting in your other sources." if the mixed plan has anything left outside this source. With zero in the other sources, it leaves out that line. **Back to the home page** is always available (SCH-13). With an extra offer, going back is the main action and Enter does it. Marked items count for nothing in what is left (SCH-26), so a session that marking empties says the same as one that ran out of cards, and offers extra new items only when the day's limit is used up, which a mark never does (SCH-27). |
| SCH-24 | A session of one source works offline (DEV-1), from either entry point and with extra new items. Opening or continuing it needs no new event, setting, table or migration. Ratings and feedback write the same events as in a mixed session (SCH-15, RES-6). **Today** reflects what is left in the mixed plan after those events. |

**Why offer extra items instead of starting them:** each new item comes back for review over the next days.
The user chooses to take on those reviews without changing the usual daily limit.

### Never ask again

The owner learns 6,000 English words and knows many of them, such as the numbers.
**Never ask again** sets an item aside for good, with one key while its card shows.
[Run a session](../guide/learning/run-a-session.md#never-ask-again) describes what users see.

| ID | Rule |
| --- | --- |
| SCH-25 | Every card to memorize in a session has **Never ask again**: a word, a concept, a command, a list, a comparison or a diagram, turned over or not, whether or not it was rated in the session. It is a `quiet` button below the card's buttons, as wide as its text and in the middle, with its key (HOME-20). For half a second after each new card it ignores clicks: the second one of a double-click was meant for the button of the card before. Quotes have none, nor have lessons. Marking records a **mark event** for each skill of the item, both directions of a word, in one transaction before the next card shows (DEV-2, DEV-20); when the device can't store it, the card stays and says so, as with an answer (DEV-15). Marking is not an answer: the card doesn't count towards the session's size (SCH-9, SCH-17), nor for its day in **Last 30 days** (STAT-7), and it is no recall (STAT-5). **End session** keeps every mark (SCH-14). |
| SCH-26 | A marked skill never comes up in a session, in **Your cards**, in the forecast or among extra new items (SCH-6 to SCH-10, SCH-19 to SCH-22, VOC-3, VOC-4, STAT-8), whatever its card says, and its item counts as **known** (STAT-10), also when it was never rated. |
| SCH-27 | A marked item never uses up **New items per day** (SCH-7) or an extra batch (SCH-22): the first rating of a marked skill is no introduction, whenever it was rated, so an item rated today and marked afterwards gives its introduction back to the day, and to its batch. A session that is running plans its day again after a mark, and its new items become the plan's, so that the next new item takes the marked one's place. It reads the day's ratings again (DEV-17) and uses the cards it keeps current as it stores ratings. Items, settings and quotes stay those it read when it started (DEV-7). In a session of one source, a batch counts the new items rated in it: one marked after it was rated gives its place back. |
| SCH-28 | The next card comes at once, and the focus goes to its main control as after any answer. Below the card, a line says what happened, with the item's name in its language: You won't be asked “seven” again. It has **Undo** and stays until the next card is answered; screen readers announce it. A line below the window scrolls into view, unless that would hide the card's main control or the start of a card higher than the window. **Undo** brings the marked card back as the current one, turned over if it was and without a typed answer, and records the taking back (SCH-30). After several marks in a row, **Undo** goes back through them one by one, and the line names the one it takes back next. When the session is done instead, the done screen comes without the line, and **Learn again** in Search takes the item back (SCH-31). |
| SCH-29 | The key is **Ctrl+Enter**, and on a Mac also **Cmd+Enter**, which the button shows there. It works on every card that has the action, also while a text field has the focus, and for a selection of items (SRC-45). It does nothing while a link has the focus, on a quote, in a lesson, or while an answer is being stored. |
| SCH-30 | A skill is **marked** when the last of its mark and unmark events, in the order of SYNC-6, is a mark. Marks are no review events and don't enter a card's replay (SCH-16): a rating of a marked card, made on a device that hasn't fetched the mark or by an app that doesn't know it, counts like any other rating and leaves the mark. **Taking an item back** records an **unmark event** for each of its skills, in one transaction: the item goes on with the schedule it had, or is new when it had none; an overdue card is due. A new mark or taking back always counts: when the device's clock is behind the last of the item's mark and unmark events, which came from a device whose clock is ahead, it gets the time just after that one. Pausing, removing and adding a source again keep marks like the other events (SRC-21, SRC-23, SRC-24); removing a hosted source deletes them with those events (HOST-14). |
| SCH-31 | An opened item to memorize in Search has **Never ask again** below its status or, when it is marked, **Learn again**, and "Never asked again" as its status instead of the lines of SEARCH-13. They act at once for every skill of the item (SCH-30), work offline, and each takes back the other. Then the status shows the new state, takes the focus and is announced. The source's panel offers the same, and **Start over** too (SRC-40). |

In the list of a source, one opened item or many selected ones are marked and taken back by the same rules (SRC-40, SRC-45).

**Mark events:** marking an item and taking it back are events of their own, like a reset (UPD-11): one per skill of the item, with its own ID (UUIDv7), the skill, the item's revision, when it happened, and the device's offset from UTC (DEV-13).
Their kind is `mark` or `unmark`, they have neither a rating nor a feedback, and their shown and answered times are both that moment ([Data model](./data-model.md#learning_events)).
On the device they live in `markEvents` (DEV-20), and they reach the account, the other devices and the progress file like every event (SYNC-1, PROG-6).

**Why two kinds and not a toggle:** each event says what it does, so the later one counts, in the same order as everywhere (SYNC-6), also when two devices mark the same item or one takes it back while the other marks it.
A toggle would count marks and unmarks, and a mark made twice would undo itself.

**Why an event per skill, as a reset has it, and not one per item:** the log, the backend's check of the skill ID (SYNC-2, KIND-7) and the replay (SCH-16) are keyed by skill, so a mark per skill needs one table on the device and two more values in one migration, and nothing else.
An item isn't a skill, so an event per item would need a second key everywhere the log is read.

**Why the mark is kept apart from the card:** a card is the FSRS state, rebuilt from ratings alone (SCH-16).
Keeping the mark in events of its own leaves that replay as it is, on every device and whatever order the events arrive in, and lets an item go on with its schedule when it is taken back.

**Why the plan is made again in a running session (SCH-27):** whoever knows eight of ten new words should still get ten to learn.
A session makes the plan again from the items and cards it read at the start (DEV-7), keeping those cards current as it stores ratings. It reads the day's ratings again, keeping earlier ratings it already read, since no download changes them while the session runs (SYNC-7).
A rating given back to the day is one the user made on a word they then said they knew, so it says nothing about how much new material the day held.

**Why Search has no Start over (SCH-31):** its question would open over the results, which are open over the page already.
Whoever looks a word up and sees that they know it wants to say just that; starting over is done where the source is looked after.

**Why Ctrl+Enter (SCH-29):** on a card to type, every letter, digit and punctuation mark belongs to the field, so no single character can be the key.
Escape closes panels and results (HOME-4, SEARCH-15), and NVDA leaves focus mode on it when it entered focus mode by itself, so screen reader users would lose the card's keys.
NVDA's and JAWS's key lists bind no chord of Ctrl with Enter; Firefox opens a focused link in a new tab on Ctrl+Enter, which is why the key does nothing on a link.
A chord with a modifier is no single-character shortcut (WCAG 2.1, 2.1.4), and Enter is the key the session already uses for **Check** and **Continue**, so the chord reads as Enter for the whole item.

**Why Cmd+Enter on a Mac (SCH-29):** there, Control+Return is the system's own shortcut for the context menu, so the page may never get it.

### Start over

Starting over makes an item new again, as if it had never been learned.
It is offered for one item (SRC-40), for a selection (SRC-45), for a whole source (SRC-47) and with an update that changes an item a lot (UPD-10).

| ID | Rule |
| --- | --- |
| SCH-32 | Starting over an item records the reset events of UPD-11 and takes away its mark if it has one; only a whole source leaves marked items alone (SRC-49). The item then has no card: it is **not started** (STAT-10), says "New, not learned yet" and comes among the new items in feed order (SCH-6), or waits for its lesson while that isn't finished (CRS-4). Its next first rating counts towards **New items per day** (SCH-7), and what was introduced earlier that day still counts too. An item can be started over when it has a card for at least one of its skills, or a mark. Quotes and reference items can't: they have no schedule. |
| SCH-33 | Starting over from the list asks first. For one item: "Start over with “thorough”?", for several "Start over with 23 items?", with the number of those that change. The text says what happens to all of them and what is lost, each part only when it applies: "All 23 are new again. 18 lose their schedule, and 7 are no longer marked Never ask again. This can't be undone." For one item: "It's new again. It loses its schedule, and it's no longer marked Never ask again. This can't be undone." The buttons are **Start over** and **Cancel**, which has the focus. |
| SCH-34 | A session or a lesson that runs while something starts over, on another device or in another window, keeps its cards (DEV-7, SYNC-7). What was answered before the reset no longer counts for the card, and what is answered after it does, in the order of SYNC-6. So a rating of a skill that has a reset event stores the card replayed from the events (SCH-16), not the one the session had. A lesson finished after the start over is finished (CRS-20). |

**Why a question and not Undo (SCH-33):** a mark has an opposite event, and a reset has none.
An event that takes a reset back would be a new kind for the backend and for every device, and it would have to say what counts when the item was rated in between.
Starting over is also rare, unlike marking, so a question doesn't stand in the way of hundreds of words.
**Update** needs no question of its own: its switches show what starts over (UPD-10).

**Why the introductions of the day stay (SCH-32):** the day's limit is about how much new material a day holds, and that material was there.
Whoever wants more on the day they start over takes extra new items (SCH-21).

### Review events

| ID | Rule |
| --- | --- |
| SCH-15 | Each rating is a review event: its own ID (UUIDv7), the skill, the item's revision, the rating, when the card was shown and when it was rated, and the device's offset from UTC (DEV-13). |
| SCH-16 | A card's state can be rebuilt by replaying its skill's review events in order, with the same settings. The replay starts after the skill's last reset event (UPD-11); a skill without review events after it is new. The stored card state is a cache of that replay. |

Feedback on a quote is a resurface event (RES-6), which follows the same rules.
The answers in a lesson become review and resurface events only when the lesson is finished (CRS-5).
Marks are events of their own, which no replay of a card reads ([Never ask again](#never-ask-again)).

**Why SCH-16:** the review log is the truth.
When reviews from several devices meet, the cards are rebuilt from the merged log (SYNC-6), and settings such as personal parameters can change later without losing history.

## Resurfacing

Quotes have the policy `resurface` ([Item kinds](./item-kinds.md)).
There is no right or wrong, also when a quote comes as a question ([Quotes](./quotes.md)): each day, a few of them come back at random, and the user's feedback makes a quote come back more or less often.

| ID | Rule |
| --- | --- |
| RES-1 | Each learning day, notablia draws up to **Quotes per day** of the user's quotes: 3 unless the user changed the setting ([Settings](./settings.md)). With fewer quotes to draw from, it draws all of them. A quote that an unfinished lesson practises isn't drawn (CRS-4). |
| RES-2 | A quote the user saw on one of the last 7 learning days is not drawn. |
| RES-3 | The draw is random, weighted by how long ago the quote was last seen, times its feedback factor: a quote seen 60 days ago is twice as likely as one seen 30 days ago. A quote never seen counts as seen 30 days ago. |
| RES-4 | A quote's feedback factor starts at 1. **More often** doubles it and **Less often** halves it, within ⅛ and 4. **Fine** keeps it. |
| RES-5 | The draw uses only the resurface events from before the learning day started (SCH-4). Each quote gets a random number computed from the account, the day and the quote, and the draw takes quotes in the order of these numbers scaled by their weights. It is the same all day, and on every device that has the same events. |
| RES-6 | A quote is shown, after its question if it has one (QUO-7), with **Less often**, **Fine** and **More often**; the keys 1 to 3 do the same. The choice is a resurface event: its own ID (UUIDv7), the skill, the item's revision, the feedback, when the quote was shown and when the feedback was given, and the device's offset from UTC (DEV-13). There is no undo. |
| RES-7 | A drawn quote is done for the day once it has feedback, given on this device or fetched from another one ([Sync](./sync.md)). Today's quotes are the drawn ones that aren't done. |
| RES-8 | When **Quotes per day** changes, today's draw is made again with the new number. Quotes already done today count towards it. |

**Why RES-2 and RES-3:** a quote comes back now and then, not every few days, and the longer it hasn't come back, the more likely it is to.
The weight grows with time and never reaches certainty, so the daily few stay a surprise.

**Why RES-5:** the draw doesn't change during the day when events from another device arrive (SYNC-6), and two devices with the same events draw the same quotes.
A quote's random number doesn't depend on the other quotes, so a quote that arrives with a download during the day takes its own place in the order and doesn't reshuffle the others.
Ordering by random numbers scaled by the weights is a weighted draw without replacement (Efraimidis and Spirakis).

**Why RES-8:** the draw takes quotes in a fixed order for the day, so a higher number adds quotes to the day's draw and a lower one cuts it, without reshuffling what was already there.

## How the rules are checked

- Unit tests in `packages/scheduler` check the settings, the intervals and their labels (SCH-1, SCH-2), the day boundary around 4:00 and time zones (SCH-4, SCH-5), the order and limit of new items (SCH-6, SCH-7), the session's size, order and end (SCH-9 to SCH-12, SCH-17), that replaying events gives the stored card state, also after a reset event (SCH-16), and the daily draw of quotes with its weights, factors and seed (RES-1 to RES-5, RES-7, RES-8). They use a fixed clock and a fixed seed.
- Unit tests of the app check the counts in **Your cards** (SCH-8), the done screen (SCH-13), **Keep going** (SCH-18), ending a session (SCH-14), and the review and resurface events it writes (SCH-15, RES-6).
- Unit tests of the scheduler and the app check one-source sessions with two sources, including a shared draw of quotes, a gated item, a reference item and a word with a direction that must wait (SCH-19). With 4 of 10 items introduced, the chosen source can use all 6 left. As the user rates them, the mixed plan has fewer new items left (SCH-20).
- Unit tests of the app check the extra offer at zero and at the used-up limit, with 1, fewer than 10, and at least 10 eligible items, and with none. They check that a learning card due within 20 minutes takes precedence, a later one doesn't, and the label uses the source's sort (SCH-21).
- Tests check that a batch spans rounds without growing, that leaving drops its unused part, that mixed learning doesn't take it over, and that another batch needs a new choice (SCH-18, SCH-22). A test checks the two counts on the done screen when learning cards in this source are due in 5 to 10 minutes and another source has due cards (SCH-23). Stories show the one-source done screen with more in that source, an extra offer, or just its next review or nothing, with and without cards left in other sources.
- Unit tests in `packages/scheduler` check, with a fixed clock, that a marked skill is left out of the mixed plan, **Your cards**, a session of one source, the extra offer and the forecast, and counts as known with and without a card (SCH-26); that a marked skill's first rating is no introduction, also when it came before the mark, and that a session's new items become the plan's again after a mark, with a batch (SCH-27); and that the mark follows the last of its events with ratings and a reset between them, in every order the events can arrive in (SCH-30).
- Unit tests of the app check the mark events a word writes, one per direction in one transaction; that a marked card doesn't count as a card of the session and that **End session** keeps it (SCH-25); the line, **Undo** and where the focus goes (SCH-28); the key on each kind of card, with a focused field, with a focused link and while an answer is stored (SCH-29); that a session reads the day's ratings again after a mark and nothing else (SCH-27); and **Never ask again** and **Learn again** in Search, with the status and its focus, and that a quote, a reference item and a lesson have neither (SCH-31). Stories show a card with **Never ask again** before and after the answer, the line with **Undo**, and a search result with "Never asked again".
- Unit tests in `packages/scheduler` check that an item started over is new, on a day on which it was introduced before, and that ratings from before and after a reset give the same card in every order they arrive in (SCH-32, SCH-34). Unit tests of the app check the question's texts for one and several items (SCH-33), and that a session that was running in another window stores the replayed card (SCH-34).
- An end-to-end test marks words with the key in a session, undoes one, finds the next new word in the marked one's place, also for a word rated before it was marked, and none of them in **Your cards** or the learning count in **Library**, then takes one back in Search and finds it due (SCH-25 to SCH-31). Another runs two browser contexts as the same user: one marks a word offline while the other rates it offline, and both end up with the word marked, its rating in the history and the same new-item count (SCH-30, SYNC-6).
- End-to-end tests run a whole first session with a common feed without lessons, Learning science basics, rating every card and giving feedback on every quote, and a session that reaches its size and goes on with **Keep going**. The sample feed is a course, so its items wait for its lessons (CRS-4).
- An end-to-end test starts from **Your cards** and from a source's panel while offline, uses an extra batch, and checks that only regular ratings and feedback reach the account after sync and that **Today** reflects them (SCH-24).

## Trade-offs

- **Default parameters for everyone.** FSRS predicts less well until a user has their own parameters.
- **Quotes are random.** A quote can stay away for a long time by chance; the growing weight makes that ever less likely, but never impossible.

## Not chosen

| Option | Why not |
| --- | --- |
| Two ratings (Again and Good) | FSRS works well with them, but the four ratings and their intervals show how rating schedules, which the first session is meant to teach. |
| Showing each card once per session | New cards would get no practice on the day they are learned. |
| Random order of new items | Notes often build on each other, so the author's order is the better default. |
| Sources one after the other | The first long source would hold back every other one. |
| A limit of new items for each source | Several numbers to balance, where one says how much new material a day holds. |
| Practising cards before they are due, outside the existing learning steps (SCH-11) | Reviewing early does less for memory. It needs scheduling rules of its own. |
| Choosing several sources or saving filters | One source covers the need. Pausing hides the others. |
| SM-2 (Anki's classic algorithm) | FSRS needs fewer reviews for the same retention. |
| A time limit per session ("5 minutes") | It cuts cards off in the middle or makes the user hurry; a number of cards is as quick to finish and shows how far it is. |
| Scheduling quotes with FSRS | A quote isn't recalled, so there is no rating to schedule from, and FSRS would bring back the same quotes in the same rhythm. |
| A strict rotation of quotes | Every quote would come back in the same order; the vision asks for a few random ones a day. |
| **Undo** after starting over | A reset has no opposite event. See SCH-33. |
| Deleting the events of an item that starts over | The log only grows (DEV-3), and the statistics of past days would change. |
| A toggle event for the mark | Two devices that both mark an item would undo the mark; with two kinds the later event counts (SYNC-6). |
| An event per item | The log, the backend's check and the replay are keyed by skill (KIND-7, SCH-16); an item isn't a skill. |
| Deleting the card instead of marking | The log only grows (DEV-3), and the schedule should come back with the item. |
| A letter as the key | On a card to type the letter goes into the field, and outside a field screen readers take letters to navigate by. |
| Escape as the key | It closes panels and results (HOME-4, SEARCH-15), and NVDA leaves focus mode on it. |
| Asking whether the user is sure | **Undo** is one selection away and Search takes an item back at any time; with hundreds of words, a question for each would defeat the purpose. |
