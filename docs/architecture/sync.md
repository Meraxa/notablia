---
type: Explanation
title: Sync
description: How reviews, feedback on quotes, resets and marks reach the account and every other device, how a new device loads them, what happens to events an app can't read, and what the user sees of it.
status: draft
tags: [architecture, sync, offline, events]
---

# Sync

A user learns offline on one laptop and continues on another where they left off.
Everything that records learning is an event in a log that only grows ([Device data](./device-data.md), DEV-12): each rating (SCH-15), each feedback on a quote (RES-6), each reset of a skill (UPD-11) and each mark of a skill and its taking back (SCH-25, SCH-30).
This page describes how those events reach the account and the user's other devices.
[Learn offline and on several devices](../guide/learning/offline-and-devices.md) in the user guide describes what users see.

## What syncs

| Data | How it reaches other devices |
| --- | --- |
| Reviews, feedback on quotes, resets and marks | As events, by the rules on this page |
| Sources, their accepted versions, pauses and **Update automatically** | Through the account's subscriptions, which every device reads (DEV-5) |
| Updates put off with **Later** | Not at all: each device keeps its own (UPD-20) |
| Settings | Per setting, the most recent change winning (SET-4, SET-5) |
| Recently opened in Search | Not at all: each device keeps its own (SEARCH-12) |
| A session that is running | Not at all: a session belongs to the device it started on |

## Rules

### Uploading

| ID | Rule |
| --- | --- |
| SYNC-1 | The app uploads every event the backend hasn't confirmed yet, oldest first, at most 500 in one request. An event counts as saved to the account once the backend has confirmed it. An event the backend can't read doesn't hold back the others (SYNC-13). |
| SYNC-2 | The backend stores each event once, by its ID: an event uploaded twice, for example by a device that never got the confirmation, is stored once. It refuses a request with an event it can't read (an unknown kind, rating or feedback, a missing field, a skill ID that isn't `<feed ID>/<item ID>/<skill>` (KIND-7) with a feed's UUID and an item ID as FEED-2 allows, or a revision that isn't `sha256:` and 64 lowercase hex digits (FEED-6)), and stores none of it. It skips, without storing, an event whose skill names a feed that no longer exists, such as a removed source from a file (HOST-14). |
| SYNC-17 | Events made in one step (DEV-21) go up like all others: 6,250 marked words are 12,500 events in 25 requests. Each request counts by itself, so when the connection is lost in between, the rest goes up with the next sync, and until then the other devices know a part. A run reads the waiting events from the device once, not again for every request; events made meanwhile follow in the same run. A confirmed request only notes its own events as saved, so open pages that show others don't read their data again. |
| SYNC-3 | The backend numbers each user's events 1, 2, 3, … in the order it stores them. One user's uploads are stored one after another, so once a device has read an event, no event with a lower number appears later. Removing a hosted source deletes its events and leaves gaps in the numbers (HOST-13); no number is given twice, also not that of a deleted event. |
| SYNC-4 | A time later than the moment the backend stores the event counts as that moment: a device whose clock is ahead can't push its events into the future. |
| SYNC-13 | When the backend refuses an upload because it can't read an event in it (SYNC-2), the app sends the events again in halves until each one that can't be read is alone. It sets those aside; all others are saved. An event set aside stays on the device and counts there, but not as saved (DEV-4). Once at each start, after all others, the app sends the events set aside again, in halves too, so a later version of the app or the backend can save them. Any other failure, such as a lost connection, sets nothing aside. |

### Fetching

| ID | Rule |
| --- | --- |
| SYNC-5 | A device fetches the user's events numbered above the highest number it has read, in order and in pages of 1,000, and remembers that number (SYNC-15). It never fetches by time. |
| SYNC-6 | Fetched events the device doesn't have yet are added to its logs, and the cards of their skills are rebuilt from the merged log (SCH-16), in one transaction; a skill's mark follows its events (SCH-30). A skill's events are replayed in the order they happened, then by ID. The first load of a device computes the cards only once, after its last page (DEV-19). |
| SYNC-7 | The app doesn't fetch while a session or a lesson runs, so a session keeps its cards and its quotes, like a download (DEV-7), and a lesson its order (CRS-2). It uploads during a session, and fetches when the session or the lesson ends. |
| SYNC-15 | An event whose kind the running app doesn't know yet (APP-7) holds the remembered number at the event before it. The run goes on with the pages after it, so the later events arrive as before. The next sync fetches from the held number again, and the event is read once an update has taught the app its kind. An event of a known kind with a value the app can't use is passed over without holding the number. |
| SYNC-16 | The first version of the app with SYNC-15 reads the account's whole log once more, from number 1: earlier versions passed over a reset (UPD-11) or a study event (CRS-9) that another device made, for good. |

### When

| ID | Rule |
| --- | --- |
| SYNC-8 | The app syncs (uploads, then fetches) while it is open: at start, a few seconds after a rating, a feedback, a mark (SCH-25, SRC-45) or a start over (SCH-32, CRS-20), once an update started items over (UPD-11), when it becomes visible again, when the browser reports that it is back online, every 5 minutes, and when a session ends. One sync runs at a time; a sync asked for while one runs follows it. Without a connection, nothing is tried until the browser reports that it is back online. |

### A new device

| ID | Rule |
| --- | --- |
| SYNC-9 | On a device that hasn't loaded the account's data yet, such as after signing in, the app says "Loading your sources and progress from your account…" without the bar, until the sources (DEV-5) and all events are on the device. Then the device counts as loaded, and the home page shows what is due in **Today**. |
| SYNC-10 | If that first load fails, the app says "Couldn't load your sources and progress" and "Check your connection and try again." with **Try again**, before showing the home page. |

### What the user sees

| ID | Rule |
| --- | --- |
| SYNC-11 | The account menu shows one line below the email address (HOME-3): "All your progress is saved to your account." when the backend has confirmed every event; "Saving 12 reviews to your account…" while a sync uploads; "You're offline. 12 reviews will be saved to your account when you're back online." without a connection; "12 reviews couldn't be saved to your account yet. notablia tries again in a few minutes." after a failed upload. When only events set aside are left (SYNC-13), it says "2 reviews can't be saved to your account. They count only on this device." A feedback on a quote, a reset and a mark count as reviews in these lines. There is no **Sync now**: syncing needs nothing from the user. |
| SYNC-12 | Apart from SYNC-14, sync status stays in the account menu: it adds no counts to **Today** and says nothing when a card was also reviewed on another device. **Sign out** in the account menu saves first (ACC-11). |
| SYNC-14 | When saving has failed for more than a day, **Today** says so above **Your cards** and the next lesson (HOME-10): "Your progress hasn't been saved to your account since 24 December. 42 reviews are only on this device." When only reading the user's sources (DEV-5) has failed for more than a day, it says "Your sources haven't been updated since 24 December." Both end with "notablia keeps trying while it's open." The day counts from the first failure after the last success, also while the app is closed. The line shows only while the last try failed, never without a connection, and goes away by itself with the next success; until then, the app reads the sources again every 5 minutes, as it saves (SYNC-8). Events set aside don't bring it up. |

**Why events:** two devices that learned offline can't conflict.
Merging their logs is taking both, an event sent twice is still one event (SYNC-2), and replaying a skill's events gives every device the same card (SYNC-6).

**Why numbers, not times (SYNC-3, SYNC-5):** a device that comes back after days offline uploads events with old times.
A fetch by time would miss them on every device that had already fetched past those times.
The number says when the backend stored an event, which only grows.

**Why SYNC-2 checks the form of skill IDs and revisions:** an event is kept for good, and it keeps the feed and the revision it names from the cleanup ([Data model](./data-model.md), DATA-7).
Without the check, a request could store text of any length in every event.
With it, an event is a few hundred bytes at most, and it can only name something of the form a real feed has.

**Why the limits work across devices:** the number of new items a day (SCH-7) and the quotes done today (RES-7) are counted from the event log.
Once both devices have synced, they count each other's events, so ten new items a day means ten in total.
Two devices learning offline at the same time can each introduce new items before they sync; the limit catches up with the next sync.

**Why SYNC-7:** a session that drops or adds cards while it runs would change its count of cards left under the user's eyes.
Both reviews of a card that was reviewed on two devices count, in the order they happened.

**Why the number is held at an event the app can't read (SYNC-15):** a device can run an older version of the app for days (APP-7), and fetch an event of a kind that version doesn't know.
Passing over it and moving on would lose it for good: a word marked on the laptop would keep coming up on the other device, also after the app there was updated.
Holding the number costs another read from that point at each sync until the app updates. An unusable value of a known kind doesn't hold the number: it could make every future sync read the rest of the log again.
The same happened to resets and study events before this rule, which SYNC-16 repairs once.

**Why SYNC-13 halves the upload:** the backend refuses a whole request and stores none of it, so one event it can't read would hold back every later one, for good.
Halving finds one such event among 500 in at most 18 more requests, and needs no change of the backend that older versions of the app would have to know.
The backend's error code tells the two failures apart: PostgreSQL's class 22 stands for data it can't read.

**Why SYNC-14 waits a day:** a failure of a few minutes solves itself, and the account menu shows it.
After a day, the user should know that this device holds the only copy.
Being offline is no failure: the user knows it, or can see it in the account menu.

**Why SYNC-9 waits:** a first session before the history arrives would show cards as new that were learned elsewhere, and their reviews would start a second history next to the first.
The wait happens once per device; afterwards the device starts offline (DEV-9).

## Storage

- The backend keeps the events in `learning_events`, numbered per user, and stores them only through the database function `save_learning_events` ([Data model](./data-model.md)). Devices read them through the Data API.
- The device marks each event the backend hasn't confirmed, as waiting or as set aside (SYNC-13), and keeps the highest number it has fetched and whether it is loaded in its `sync` table, and since when saving or reading the sources fails in its `failures` table ([Device data](./device-data.md)).
- Signing out deletes the device's copy (ACC-10); the account's stays, and signing in again loads it (SYNC-9).

## How the rules are checked

- End-to-end tests against the local stack call `save_learning_events` as two users and signed out: an event sent twice is stored once (SYNC-2), an event of a feed that no longer exists is skipped (SYNC-2), numbers follow the order of storing without gaps, and the ones of a removed hosted source's events are never given again (SYNC-3), a time in the future is stored as now (SYNC-4), a malformed event, such as one with a skill ID or a revision of the wrong form, fails its whole request (SYNC-2), and each user reads only their own events (DATA-9).
- Unit tests of the app with `fake-indexeddb` check what is uploaded and marked as saved (SYNC-1), paging and the highest number (SYNC-5), the merge and the rebuilt cards (SYNC-6), that no fetch runs during a session (SYNC-7), when syncs run and that only one runs at a time (SYNC-8), each status line (SYNC-11), that events which can't be read are found and set aside while a lost connection sets nothing aside (SYNC-13), and when Today says that saving or updating fails (SYNC-14).
- Unit tests of the app check that an event of an unknown kind holds the number, that the events after it still arrive, that the events the device already has are added once, and that the number moves on once the app knows the kind (SYNC-15). A test checks that the first version with the rule reads the whole log again from 1, and brings back a reset an earlier version passed over (SYNC-16). With the upload of a mark, they check the events of a word, one per direction, and that a mark counts in the status lines (SCH-25, SYNC-11).
- Unit tests in `packages/scheduler` check that replaying a merged log gives the same card on every device, whatever order the events arrived in (SYNC-6).
- An end-to-end test against the local stack runs two browser contexts as the same user: each learns offline, one marks words (SCH-25), both come back online, and both end up with the same cards, the same marks, the same new-item count and the same quotes done (SYNC-1 to SYNC-6). Another one signs in on a fresh context and sees the loading state, then the cards learned in the first (SYNC-9).
- Unit tests of the app check that 12,500 waiting events go up in 25 requests from one read of the device, that a failure after the third keeps exactly the rest waiting, and that events made during the run go up too (SYNC-17). They check that a reset of a lesson that another device made arrives and makes it unfinished (CRS-20).
- An end-to-end test puts an event the backend can't read between others, and finds all others in the account (SYNC-13).
- An end-to-end test signs out with unsaved reviews online and sees no warning, then offline and sees it (ACC-11).

## Trade-offs

- **A card can be reviewed on two devices.** Two devices that are offline at the same time both show a due card, and both reviews count. The next interval comes from both.
- **The daily limits can be passed for a day** while two devices learn offline at the same time.
- **A device whose clock is behind** puts its events in the past. Their order on the user's other devices follows those times.
- **Starting over on a device whose clock is behind** leaves the ratings that other devices made within that difference, because they come after the reset. Moving the reset forward would drop the user's next ratings on that device instead.
- **The log only grows.** A review takes a few hundred bytes, so years of daily learning stay a few megabytes. Marking 6,000 words at once adds about 4 megabytes.
- **A step can arrive in parts.** While 12,500 events go up, another device may know the mark of only one direction of a word and still ask the other (SYNC-17). The rest puts it right.
- **A device on an older version of the app** reads the events it can't use at every sync until it updates (SYNC-15).

## Not chosen

| Option | Why not |
| --- | --- |
| Syncing card states, the newest one winning | The reviews of one of two offline devices would be lost, and FSRS would schedule from a history that is missing reviews. |
| Fetching events by time | Events uploaded late with old times would be missed (see SYNC-3). |
| A sync engine, such as PowerSync, ElectricSQL, Replicache or Dexie Cloud | Each adds a service or a second database next to the backend's PostgreSQL, for one log that only grows. |
| Pushing events to open devices at once, over a socket | A second channel and a service for little gain: syncing when the app becomes visible covers moving from one device to the other. |
| Fetching before every session, with the session waiting | Learning would wait for the network (DEV-1), and SYNC-8 already syncs when the app becomes visible. |
| A **Sync now** button | Syncing runs on its own often enough; a button would suggest that the user has to think about it. |
| Letting the backend store the readable part of a request | Older versions of the app would take the whole request as saved and forget the events that weren't. |
| Syncing Recently opened | A table and sync work for a short list that is quickly rebuilt (see [Search](./search.md)). |
| Storing the events of unknown kinds until the app knows them | A table, a conversion at each start and a check of what the app knows, for what a held number does by itself (SYNC-15). |
| Fetching only the kinds the app knows | The device would still move past the numbers of the events it didn't get, and lose them for good. |
| The backend leaving out what an app can't read | Devices read the events through the Data API (SYNC-5), and the backend would have to know every version's kinds. |
