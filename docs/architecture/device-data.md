---
type: Explanation
title: Device data
description: What the app keeps on the device so learning works offline, how it gets there, and how the app starts from it.
status: draft
tags: [architecture, offline, indexeddb, dexie]
---

# Device data

notablia works offline first: everything needed to learn is on the device, and the app never waits for the backend while you learn.
This page describes the local database, how items reach it, and how the app starts from it.
The backend's tables are in [Data model](./data-model.md); signing out deletes everything on this page ([Accounts](./accounts.md), ACC-10).

## The local database

The app keeps its data in IndexedDB through [Dexie](https://dexie.org), in one database named `notablia`.
Dexie's schema versions upgrade it when the app changes.

| Table | Holds | Key |
| --- | --- | --- |
| `sources` | The user's subscriptions: feed ID, URL (none for a source from a file, HOST-14), the accepted version and its title, author, homepage, description, license, credits and item count, when it was added, **Update automatically**, the pause, the last update (UPD-13), the newest version with the counts of its update (UPD-7), the failed fetches (UPD-23), the last upload of a source from a repository (UP-9), and the version put off with **Later** (UPD-20) | feed ID |
| `items` | The items of each accepted version: feed ID, item ID, position, revision, kind, policy, URL, and the kind's content as one object (KIND-4) | feed ID and item ID |
| `media` | Which media files of the accepted versions are on the device; the files themselves are in Cache Storage (MEDIA-10) | SHA-256 |
| `failures` | What keeps failing, saving to the account or reading the sources from it, and since when (SYNC-14) | what fails |
| `pausedWays` | That the user can't listen or speak now, and since when (VOC-19, VOC-22); never sent to the account | the way |
| `seenHints` | The hints the user no longer needs, such as who turns speech into text (VOC-21); never sent to the account | the hint |
| `resurfaceEvents` | Every feedback on a quote (RES-6), never changed or deleted, marked while the backend hasn't confirmed it (SYNC-1) | event ID |
| `settings` | Each setting the user changed, with when, and whether the change still has to be sent (SET-2, SET-4) | name |
| `reviews` | The review log (SCH-15): every rating, never changed or deleted, marked while the backend hasn't confirmed it (SYNC-1) | review ID |
| `resetEvents` | Every reset of a skill (UPD-11), never changed or deleted, marked while the backend hasn't confirmed it (SYNC-1) | event ID |
| `markEvents` | Every mark of a skill and every taking back (SCH-25, SCH-30), never changed or deleted, marked while the backend hasn't confirmed it (SYNC-1) | event ID |
| `marked`, `takenBack` | The last mark or taking back of each skill that has one, in `marked` when it is a mark and in `takenBack` otherwise (SCH-30). Like `cards`, they are computed from the events, `markEvents` | skill ID |
| `searchHistory` | The 10 items last opened in Search or in the list of a source, with when (SEARCH-12, SRC-38); never sent to the account | feed ID and item ID |
| `removedSources` | The hosted sources removed on the account, whose cards and events the device deletes at every read of the subscriptions (HOST-14) | feed ID |
| `cards` | Each skill's current FSRS state (SCH-16) | skill ID |
| `sync` | One row: the highest event number read (SYNC-5, SYNC-15), whether the device has loaded the account's data (SYNC-9), and whether the first load still has to compute the cards (DEV-19) | – |

`localStorage` keeps only what the app needs before the database opens: the session (`notablia-auth:session`), the account with its name and email address (`notablia.account`) and a pending sign-out ([Accounts](./accounts.md)).

## Rules

### Learning offline

| ID | Rule |
| --- | --- |
| DEV-1 | Learning needs no connection. The learning sections of the home page, search, the list of a source's items, sessions, the done screen, lessons, learning from a source's panel, and **Settings** read and write only the local database. This includes extra new items for one source (SCH-24). |
| DEV-2 | A rating writes its review event and the card's new state in one transaction, before the next card shows. Closing the app in the middle of a session loses at most the card on screen. A lesson writes its answers only when it is finished (CRS-5): closing the app in the middle of one drops them (CRS-10). |
| DEV-3 | The `reviews`, `resurfaceEvents`, `resetEvents`, `studyEvents` and `markEvents` tables only grow. No rating, feedback, reset, finished lesson or mark is changed or deleted, except by signing out (ACC-10) or with a removed source from a file (HOST-14). Only its mark as not yet saved changes (SYNC-1). |
| DEV-4 | A review, a feedback on a quote, a reset or a mark counts as not saved to the account until the backend has confirmed it (SYNC-1). The sync line in the account menu (SYNC-11) and the sign-out warning (ACC-11) count these. |

| DEV-15 | When the device can't store an answer, for example because it is full, the card stays, nothing counts, and the card says "This answer couldn't be saved on this device. Check that it has free space, and answer again." A mark or a taking back that can't be stored leaves everything as it was and says "This change couldn't be saved on this device. Check that it has free space, and try again." (SCH-25, SCH-31, SRC-40), and so does an action on a selection or a start over (SRC-46, SRC-48). The focus stays on **Never ask again** or **Undo** when it was there, so that trying again doesn't rate the card. A lesson that can't be stored stays open at its last step and says "This lesson couldn't be saved on this device. Check that it has free space, and try again." When a full disk made the browser close the local database, the next try opens it again. |

### Getting items onto the device

| ID | Rule |
| --- | --- |
| DEV-5 | At every start with a connection, when the app becomes visible again, when the browser reports that it is back online, after an update check (UPD-1) and after the user changed a source on this device, the app reads the user's subscriptions. It downloads the items of any accepted version it doesn't have yet, deletes the items and media of sources the user no longer has, and with a hosted source also its cards and events (HOST-14), and stores each source's pause, switch, last update and pending update (UPD-7). A new source from an agent that waits (HOST-17) is stored with its title, item counts, newest version and when the agent created it, without items, apart from the user's sources. |
| DEV-6 | A download replaces a source's items in one transaction, so a session never sees half a source. |
| DEV-7 | A download never interrupts a session: items that arrive during one are used from the next session on. A session reads its items, cards, settings and quotes when it starts, and keeps its cards current as it stores ratings. After a mark it reads the day's ratings again to plan its day (SCH-27). |
| DEV-8 | Once the first source is on the device, the app asks the browser to keep its storage (`navigator.storage.persist()`), so the browser doesn't delete it when space runs low. |

### Starting

| ID | Rule |
| --- | --- |
| DEV-9 | When the device holds a session, the account it belongs to (`notablia.account`) and has loaded the account's data (SYNC-9), the app shows the home page from the local database at once, without waiting for the backend. It then checks the session, downloads (DEV-5) and syncs (SYNC-8) in the background. |
| DEV-10 | When that background check finds that the backend no longer accepts the session, the app shows the sign-in screen (ACC-8). A check that fails for lack of a connection changes nothing. |
| DEV-11 | Without a session or before the device has loaded the account's data, the app checks the backend first and shows the offline page when it can't reach it (APP-5). After signing in, it loads the account's data (SYNC-9). |

**Why DEV-9:** learning on a train or a plane is the reason to work offline first.
Waiting for the backend at every start would also make every start as slow as the network.

### Speed

| ID | Rule |
| --- | --- |
| DEV-16 | The app stays fast with 6,250 words, which make up to 12,500 cards, and 50,000 ratings. All times below hold with 12,500 mark events and 12,500 reset events as well, which is every word marked once and started over once. |
| DEV-17 | **Today** and the start of a session never read the whole log of ratings. They read the day's ratings and the earlier ratings needed to tell when a skill was introduced and which direction is next (VOC-4). Earlier ratings of fully marked items aren't needed for either. Feedback on quotes, finished lessons and the resets of lessons are read whole. Marks and the resets of items can be as many as the cards: of the marks, they read only which skills are marked (`marked`, DEV-20), and resets only for the skills whose ratings they read. A running session keeps the marks and the earlier ratings it already read, rather than reading them again between cards (SCH-27). |
| DEV-18 | **Progress** reads the whole log after **Today** and **Library** show (HOME-16), and again when events arrive or a new learning day starts, not every minute and not when events are only noted as saved. While the panel is open, it waits until the panel is closed. |
| DEV-19 | On the first load of a device (SYNC-9), the events are stored page by page, and the cards are computed once from all of them at the end. A load that is interrupted goes on with the next page and computes the cards at its end. |

| What | At most |
| --- | --- |
| **Today**, from opening the app | 1 second |
| **Start learning**, until the first card shows | 1 second |
| An answer or a mark, until the next card shows | 100 ms |
| A letter typed in search, until its results show | 100 ms |
| Opening a source panel, until its existing content shows (SRC-34) | No slower than opening the panel without the list |
| Opening a source panel, until the first item rows show (SRC-34) | 1 second |
| A letter typed in its filter, until the matching rows show (SRC-34) | 100 ms, including the first keystroke |
| A row of **Select items**, or **Select all** with 6,250 words, until it shows (SRC-42, SRC-44) | 100 ms |
| **Never ask again**, **Learn again**, **Undo** or **Start over** for 6,250 words, until the list shows it (SRC-46, SRC-47) | 5 seconds |
| 12,500 marks or resets going up, or arriving from another device, without the time on the network (SYNC-17, SYNC-6) | 10 seconds |
| **Progress** | 2 seconds |
| The first load of a device, without the time on the network | 20 seconds |
| The progress file (PROG-1) | 5 seconds |

**Why these numbers:** 12,500 cards are a list of 6,250 words in both directions, and 50,000 events are about two years of 70 answers a day.
Up to 100 ms feels immediate, and up to a second doesn't interrupt a thought.

**Why DEV-17:** reading 50,000 events out of IndexedDB takes longer than everything else Today does.
What Today needs from them is only which skills were started or answered today, and which first direction was started first.

The same holds for marks: 12,500 of them take a quarter of a second to read on a slow laptop, which **Today** doesn't have, and their skill IDs alone a tenth of that.

For the same reason, a read of the subscriptions that brings nothing new writes nothing: a write would make the open sections and panels read their data again.

## Events

Learning progress syncs between devices ([Sync](./sync.md)), so a user can learn offline on one laptop and continue on another where they left off ([Vision](../vision.md#platforms-hosting-and-growth)).
Everything that records learning is stored so that it can sync.

| ID | Rule |
| --- | --- |
| DEV-12 | Learning progress is recorded in a log that only grows: ratings (SCH-15), quote feedback (RES-6), resets (UPD-11), finished lessons (CRS-9) and marks with their taking back (SCH-25, SCH-30). Starting a session doesn't write an event (SCH-24). Each event has its own ID (UUIDv7). What the device knows about progress, such as the cards, is built from the events and can be rebuilt from them (SCH-16). |
| DEV-13 | An event records when it happened by the device's clock, and the device's offset from UTC at that moment, so every device puts it on the same learning day (SCH-4). |
| DEV-14 | Settings are not events. Each setting records when it was last changed. When two devices disagree, the most recent change of each setting wins. |
| DEV-20 | A mark writes a mark event for every skill of the item, and a taking back an unmark event for each, in one transaction before the next card shows (SCH-25, SCH-30). A skill is marked when the last of its mark and unmark events in the order of SYNC-6 is a mark. The device keeps that last event of each skill in `marked` or `takenBack`, changed in the same transaction as `markEvents`, whether the user marks, a sync or a first load brings marks (SYNC-6, SYNC-9), or a removed source takes its events along (HOST-14). |
| DEV-21 | One action on many items is one step: marking, taking back, starting over (SRC-45) and starting over with a source (SRC-47) write all their events, and what `cards`, `marked` and `takenBack` keep of them, in one transaction. It is stored completely or not at all, also when the disk is full (DEV-15) or the app closes in the middle. There is no limit of its own: a source holds at most 10,000 items (FEED-3). |

**Why `marked` and `takenBack` (DEV-20):** a table of the marked skills alone is read by its keys, in a few hundredths of a second.
And with the last event of each skill at hand, neither a new mark nor a merge has to read the earlier ones.

**Why one transaction and no parts (DEV-21):** on a laptop slowed down 4 times, storing marks for 6,250 words takes about one and a half seconds, and starting over with them, all marked before, about four.
Parts would need a note of what is still to do, and a way to go on after a restart, to save time that nobody waits for.

**Why events:** two devices that learned offline can't conflict ([Sync](./sync.md)).

**Why settings are different:** a setting has no history worth merging, and losing an older change of the session length harms nobody.

## How the rules are checked

- Unit tests with `fake-indexeddb` check the rating transaction (DEV-2), the review log (DEV-3), the unsaved count (DEV-4), the download (DEV-5 to DEV-7) and the start without a backend (DEV-9 to DEV-11).
- Unit tests with `fake-indexeddb` check that a mark and a taking back write one event per skill of the item in one transaction, and that the mark follows the last of its events, whatever order they arrived in (DEV-20). A test checks that a session reads the day's ratings again after a mark, and no items, cards, settings or quotes (DEV-7, SCH-27).
- Unit tests with `fake-indexeddb` check that an action on 6,250 words writes everything, and nothing at all when one write in it fails (DEV-21); that `marked` and `takenBack` agree with `markEvents` after a mark, a taking back, a start over, a merge in any order, a first load and a removed source, and that the upgrade of the database fills it (DEV-20); and that Today and a session read no mark events, and no resets of skills without a rating (DEV-17).
- An end-to-end test against the local stack subscribes to a feed and runs the app's download, which reads the user's subscriptions and items through the Data API in pages of 1,000 rows (DEV-5).
- End-to-end tests against a production build that reaches the local stack sign in, add a common feed without lessons, go offline, restart the app and run a session (DEV-1, DEV-9). Another one adds a second source from outside the app during a session, and checks that the download arrives and the session goes on with its own cards (DEV-7).
- Unit tests check that an answer the device can't store keeps the card (DEV-15), which events Today and a session read (DEV-17), and that an interrupted first load ends with the same cards as one in one go (DEV-19).
- `pnpm --filter @notablia/web measure:speed` fills a production build with the amounts of DEV-16, slows Chromium's processor down 4 times to stand in for a slow laptop, and prints each time next to its limit. For browsing, one source holds the 6,250 words, with sounds and pictures on the device. Measure the existing panel content against the baseline before browsing, the first rows from a cold open, and the first and later filter keystrokes. It runs when called, not in CI, where times vary too much to decide about a pull request.
- An end-to-end test of a first run checks that the browser was asked to keep the storage (DEV-8).

## Trade-offs

- **The measured times are an approximation.** Slowing the processor doesn't slow the storage, so a slow laptop can take longer than the measurement. The owner's daily use on a laptop is the real test.
- **A completely full disk can cost the local data.** When other apps take the last byte, Chromium may drop the database at the next write. The app then loads the account's data again (SYNC-9), so only answers not saved to the account yet are lost. notablia's own large files, the sounds, stop before that point (MEDIA-15).
- **Unsaved reviews live only on the device.** Reviews made offline reach the account at the next sync. Losing the device or clearing the browser's data before then loses them.
- **A first start needs a connection.** A device that has never been signed in has nothing to show offline.

## Not chosen

| Option | Why not |
| --- | --- |
| `idb`, a thin wrapper around IndexedDB | Indexes, queries and schema versions would be left to notablia. Dexie is widely used, typed and easy to test with `fake-indexeddb`. |
| Keeping items in Cache Storage | It holds responses, not records: no indexes and no transactions. |
| Starting from the backend and caching for offline only | Every start would wait for the network, and offline would be a separate path that is rarely tested. |
