---
type: Explanation
title: Scheduling
description: How FSRS schedules memorize items, how quotes resurface, what a rating does, when a learning day starts, and how a session is put together.
status: draft
tags: [architecture, scheduling, fsrs, sessions]
---

# Scheduling

notablia schedules memorize items with FSRS, a spaced-repetition algorithm that predicts when you are about to forget something.
Quotes don't have to be recalled: they resurface now and then, drawn at random each day.
Scheduling runs on the device, so learning works offline ([Technology stack](./stack.md)).
[Your first session](../guide/getting-started/your-first-session.md), [Answer exercises and rate yourself](../guide/learning/answer-and-rate.md), [Today on your home page](../guide/learning/home-page.md#today), [Run a session](../guide/learning/run-a-session.md) and [Resurfacing quotes](../guide/content/resurfacing-quotes.md) describe what users see.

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

The rules on this page cover the items of the sources the user has and hasn't paused: a paused source's items are left out of sessions, counts, new items and the draw of quotes (SRC-21), and so are items a source no longer holds (UPD-16).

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
| SCH-6 | The user's sources take turns with new items: the next one comes from the source that introduced the fewest that learning day, and from the one added first when several are equal. Within a source, new items come in feed order; the second directions of words come in between (VOC-4). An item that a lesson practises is gated until that lesson is finished, and items first rated in a lesson count as introduced (CRS-4, CRS-6). |
| SCH-7 | At most **New items per day** new items are introduced per learning day, counted over all sources: 10 unless the user changed the setting ([Settings](./settings.md)). An item counts as introduced when it is first rated, on any device whose events this one has fetched ([Sync](./sync.md)); each direction of a word counts as one (VOC-1). Quotes are not new items: they come through the daily draw (RES-1). |

**Why sources take turns:** a vocabulary list holds thousands of words.
In the order they were added, every source added after it would wait for months.

### Sessions

| ID | Rule |
| --- | --- |
| SCH-8 | **Your cards** in **Today** shows how many cards are due ("12 to review"), how many new items are left for today ("10 new") and, when the user has quotes, how many of today's quotes are left ("3 quotes"). With none of them, it says "Done for today" if the user has answered that day, or "Nothing to learn right now" otherwise, and when the next card is due. There is no **Start learning** button (HOME-9). When a lesson is next, its card stands beside **Your cards** (CRS-14 to CRS-16). |
| SCH-9 | **Start learning** starts a session of at most **Cards per session** cards: 20 unless the user changed the setting ([Settings](./settings.md)). It draws from every due card, today's remaining new items and today's remaining quotes. |
| SCH-17 | Every card the session shows counts towards its size: a card that comes back in its learning steps counts each time, and so does a quote. |
| SCH-10 | A session shows due learning and relearning cards first, as soon as they are due. Otherwise it alternates: two review cards, then one new item, while both are left. After every four of these cards, it shows one of today's quotes, while quotes are left. When only quotes are left, they come one after another. Review cards come in order of due time, the most overdue first. Of a word's two directions, only one comes up on a day (VOC-3). |
| SCH-11 | When only learning or relearning cards are left and none is due yet, the session shows the one due soonest if it is due within 20 minutes. Otherwise the session is done. |
| SCH-12 | The session shows how many cards are left: the cards still to come before the session reaches its size, or fewer when less is left to learn today. |
| SCH-13 | When the session is done, the app shows how many cards the user went through. If nothing is left for today, it says "Done for today" and when the next card is due ("Next review in 10 min", "Next review tomorrow", "Next review in 3 days"), with **Back to the home page**. If the session reached its size and more is left, it says how much is left ("12 more are waiting today."), with **Keep going** and **Back to the home page**. |
| SCH-18 | **Keep going** starts a new session under the same rules, of the same size. |
| SCH-14 | **End session** returns to the home page at any time. Every rating and every quote's feedback made so far is kept. |

**Why SCH-10:** reviews and new items take turns, so a session that ends early still has some of each.
Quotes come between them as a pause from recalling, and never push a due card out of a session: a session that reaches its size before the quotes are through leaves them for the next one.

**Why a number of cards, not a time limit:** a session of 20 cards is easy to finish on a short ride, and the count at the top shows how far it is.
A timer would cut cards off in the middle, or make the user hurry.

### Review events

| ID | Rule |
| --- | --- |
| SCH-15 | Each rating is a review event: its own ID (UUIDv7), the skill, the item's revision, the rating, when the card was shown and when it was rated, and the device's offset from UTC (DEV-13). |
| SCH-16 | A card's state can be rebuilt by replaying its skill's review events in order, with the same settings. The replay starts after the skill's last reset event (UPD-11); a skill without review events after it is new. The stored card state is a cache of that replay. |

Feedback on a quote is a resurface event (RES-6), which follows the same rules.
The answers in a lesson become review and resurface events only when the lesson is finished (CRS-5).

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
- End-to-end tests run a whole first session with a common feed without lessons, Learning science basics, rating every card and giving feedback on every quote, and a session that reaches its size and goes on with **Keep going**. The sample feed is a course, so its items wait for its lessons (CRS-4).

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
| SM-2 (Anki's classic algorithm) | FSRS needs fewer reviews for the same retention. |
| A time limit per session ("5 minutes") | It cuts cards off in the middle or makes the user hurry; a number of cards is as quick to finish and shows how far it is. |
| Scheduling quotes with FSRS | A quote isn't recalled, so there is no rating to schedule from, and FSRS would bring back the same quotes in the same rhythm. |
| A strict rotation of quotes | Every quote would come back in the same order; the vision asks for a few random ones a day. |
