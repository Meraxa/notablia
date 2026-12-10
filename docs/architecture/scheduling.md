---
type: Explanation
title: Scheduling
description: How FSRS schedules memorize items, what a rating does, when a learning day starts, and how a session is put together.
status: draft
tags: [architecture, scheduling, fsrs, sessions]
---

# Scheduling

notablia schedules memorize items with FSRS, a spaced-repetition algorithm that predicts when you are about to forget something.
Scheduling runs on the device, so learning works offline ([Technology stack](./stack.md)).
[Your first session](../guide/getting-started/your-first-session.md) and [Answer exercises and rate yourself](../guide/learning/answer-and-rate.md) describe what users see.

The scheduler lives in the package `@notablia/scheduler` (`packages/scheduler/`), plain TypeScript around [`ts-fsrs`](https://github.com/open-spaced-repetition/ts-fsrs), with no AWS code and no browser APIs.
The resurface scheduler for quotes joins it in M4.

## Skills and cards

Progress is tracked per **skill**: an item plus a direction or exercise family ([Vision](../vision.md#core-concepts)).
A concept has one skill, `recall`: seeing the term and recalling the explanation.
Its ID is `<feed ID>/<item ID>/recall`.

Each skill has a **card**: the FSRS state that says when it is due (state, due time, stability, difficulty, repetitions, lapses, last review, learning step). Its card ID is the skill ID.
A skill without a card is **new**.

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
| SCH-6 | New items are introduced in order: sources in the order they were added, and within a source in feed order. |
| SCH-7 | At most 10 new items are introduced per learning day, counted over all sources. An item counts as introduced when it is first rated. |

The limit becomes a setting with M4 ([Settings](../guide/account/settings.md)).

### Sessions

| ID | Rule |
| --- | --- |
| SCH-8 | The start screen shows how many cards are due ("12 to review") and how many new items are left for today ("10 new"). With neither, it says "Nothing to learn right now." and when the next card is due, and has no **Learn** button. |
| SCH-9 | **Learn** starts a session with every due card and today's remaining new items. |
| SCH-10 | A session shows due learning and relearning cards first, as soon as they are due. Otherwise it alternates: two review cards, then one new item, while both are left. Review cards come in order of due time, the most overdue first. |
| SCH-11 | When only learning or relearning cards are left and none is due yet, the session shows the one due soonest if it is due within 20 minutes. Otherwise the session is done. |
| SCH-12 | The session shows how many cards are left: the due cards, the new items still to come, and the learning cards due within 20 minutes. |
| SCH-13 | When the session is done, the app shows how many cards were rated and when the next card is due ("Next review in 10 min", "Next review tomorrow", "Next review in 3 days"). |
| SCH-14 | **End session** returns to the start screen at any time. Every rating made so far is kept. |

**Why SCH-10:** reviews and new items take turns, so a session that ends early still has some of each.
M4 replaces the end of a session with a time box and mixes in the other policies ([Run a session](../guide/learning/run-a-session.md)).

### Review events

| ID | Rule |
| --- | --- |
| SCH-15 | Each rating is a review event: its own ID (UUIDv7), the skill, the item's revision, the rating, when the card was shown and when it was rated, and the device's offset from UTC (DEV-13). |
| SCH-16 | A card's state can be rebuilt by replaying its skill's review events in order, with the same settings. The stored card state is a cache of that replay. |

**Why SCH-16:** the review log is the truth.
When reviews from several devices meet in M5, the cards are rebuilt from the merged log, and settings such as personal parameters can change later without losing history.

## How the rules are checked

- Unit tests in `packages/scheduler` check the settings, the intervals and their labels (SCH-1, SCH-2), the day boundary around 4:00 and time zones (SCH-4, SCH-5), the order and limit of new items (SCH-6, SCH-7), the session order and its end (SCH-9 to SCH-12), and that replaying events gives the stored card state (SCH-16). They use a fixed clock.
- Unit tests of the app check the start screen's counts (SCH-8), the done screen (SCH-13), ending a session (SCH-14) and the review events it writes (SCH-15).
- An end-to-end test runs a whole first session with the sample feed, rating every card, and checks the done screen.

## Trade-offs

- **Default parameters for everyone.** FSRS predicts less well until a user has their own parameters.
- **No time box yet.** A session with many due cards runs long until M4.

## Not chosen

| Option | Why not |
| --- | --- |
| Two ratings (Again and Good) | FSRS works well with them, but the four ratings and their intervals show how rating schedules, which the first session is meant to teach. |
| Showing each card once per session | New cards would get no practice on the day they are learned. |
| Random order of new items | Notes often build on each other, so the author's order is the better default. |
| SM-2 (Anki's classic algorithm) | FSRS needs fewer reviews for the same retention. |
