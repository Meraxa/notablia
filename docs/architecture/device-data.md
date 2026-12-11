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
| `sources` | The user's subscriptions: feed ID, URL, the accepted version and its title, author, homepage and item count, and when it was added | feed ID |
| `items` | The items of each accepted version: feed ID, item ID, position, revision, kind, policy, URL, and the kind's content as one object (KIND-4) | feed ID and item ID |
| `media` | The media files of the accepted versions, as blobs with their type (MEDIA-10) | SHA-256 |
| `resurfaceEvents` | Every feedback on a quote (RES-6), never changed or deleted | event ID |
| `settings` | Each setting the user changed, with when, and whether the change still has to be sent (SET-2, SET-4) | name |
| `reviews` | The review log (SCH-15): every rating, never changed or deleted | review ID |
| `searchHistory` | The 10 items last opened in Search, with when (SEARCH-12); never sent to the account | feed ID and item ID |
| `cards` | Each skill's current FSRS state (SCH-16) | skill ID |

`localStorage` keeps only what the app needs before the database opens: the session (`notablia-auth:session`), the account with its name and email address (`notablia.account`) and a pending sign-out ([Accounts](./accounts.md)).

## Rules

### Learning offline

| ID | Rule |
| --- | --- |
| DEV-1 | Learning needs no connection. The Today screen, a session, the done screen, Search and Settings read and write only the local database. |
| DEV-2 | A rating writes its review event and the card's new state in one transaction, before the next card shows. Closing the app in the middle of a session loses at most the card on screen. |
| DEV-3 | The `reviews` and `resurfaceEvents` tables only grow. No rating or feedback is changed or deleted, except by signing out (ACC-10). |
| DEV-4 | Until events sync (M5), every review and every feedback on a quote counts as not saved to the account for the sign-out warning (ACC-11). |

### Getting items onto the device

| ID | Rule |
| --- | --- |
| DEV-5 | At every start with a connection, and when the browser reports that it is back online, the app reads the user's subscriptions and downloads the items of any accepted version it doesn't have yet. |
| DEV-6 | A download replaces a source's items in one transaction, so a session never sees half a source. |
| DEV-7 | A download never interrupts a session: items that arrive during one are used from the next session on. |
| DEV-8 | Once the first source is on the device, the app asks the browser to keep its storage (`navigator.storage.persist()`), so the browser doesn't delete it when space runs low. |

### Starting

| ID | Rule |
| --- | --- |
| DEV-9 | When the device holds a session, the account it belongs to (`notablia.account`) and at least one source, the app shows the Today screen from the local database at once, without waiting for the backend. It then checks the session and downloads (DEV-5) in the background. |
| DEV-10 | When that background check finds that the backend no longer accepts the session, the app shows the sign-in screen (ACC-8). A check that fails for lack of a connection changes nothing. |
| DEV-11 | Without a session or without local data, the app starts as before: it checks the backend first and shows the offline page when it can't reach it (APP-5). |

**Why DEV-9:** learning on a train or a plane is the reason to work offline first.
Waiting for the backend at every start would also make every start as slow as the network.

## Sync-ready data

Learning progress syncs between devices with M5, so a user can learn offline on the phone and on the desk and continue where they left off ([Vision](../vision.md#platforms-hosting-and-growth)).
Until then, everything that records learning is stored so that M5 can sync it without reworking it.

| ID | Rule |
| --- | --- |
| DEV-12 | Everything a user does while learning is recorded as an event in a log that only grows: ratings (SCH-15) and, from M4a, other learning actions, such as asking for a quote more or less often. Each event has its own ID (UUIDv7). What the device knows about progress, such as the cards, is built from the events and can be rebuilt from them (SCH-16). |
| DEV-13 | An event records when it happened by the device's clock, and the device's offset from UTC at that moment, so every device puts it on the same learning day (SCH-4). |
| DEV-14 | Settings are not events. Each setting records when it was last changed. When two devices disagree, the most recent change of each setting wins. |

**Why events:** two devices that learned offline can't conflict.
Merging their logs is taking both, an event sent twice is still one event, and replaying a skill's events gives every device the same card.
Keeping the newest card state instead would drop the reviews of one device, and FSRS would schedule from a history that is missing reviews.

**Why settings are different:** a setting has no history worth merging, and losing an older change of the session length harms nobody.

What M5 adds, worked out with that milestone:

- Devices upload their events; the backend stores each one once, whatever is sent twice.
- The backend numbers events in the order it receives them, and a device fetches the events after the last number it has seen. It never fetches by time: a device that comes back after days offline uploads events with old times, which a fetch by time would miss.
- A skill's card is rebuilt from the merged events, ordered by when they happened and then by ID. Times in the future are treated as the time they arrived.
- Devices sync while the app is open: after ratings, at start, when the app becomes visible or the connection comes back, every few minutes, and before a session starts. Syncing in the background while the app is closed, where browsers allow it, is only an addition: the merge is right however late a device syncs, and frequent syncing only makes it rare to review a card the other device has already reviewed.

## How the rules are checked

- Unit tests with `fake-indexeddb` check the rating transaction (DEV-2), the review log (DEV-3), the unsaved count (DEV-4), the download (DEV-5 to DEV-7) and the start without a backend (DEV-9 to DEV-11).
- An end-to-end test against the local stack subscribes to a feed and runs the app's download, which reads the user's subscriptions and items through the Data API in pages of 1,000 rows (DEV-5).
- End-to-end tests against a production build that reaches the local stack sign in, add the sample feed, go offline, restart the app and run a session (DEV-1, DEV-9). Another one adds a second source from outside the app during a session, and checks that the download arrives and the session goes on with its own cards (DEV-7).
- An end-to-end test of a first run checks that the browser was asked to keep the storage (DEV-8).

## Trade-offs

- **Reviews live only on the device until M5.** Signing out, clearing the browser's data or losing the device loses review history. This is accepted for the personal phase ([Accounts](./accounts.md)).
- **A first start needs a connection.** A device that has never been signed in has nothing to show offline.

## Not chosen

| Option | Why not |
| --- | --- |
| `idb`, a thin wrapper around IndexedDB | Indexes, queries and schema versions would be left to notablia. Dexie is widely used, typed and easy to test with `fake-indexeddb`. |
| Keeping items in Cache Storage | It holds responses, not records: no indexes and no transactions. |
| Starting from the backend and caching for offline only | Every start would wait for the network, and offline would be a separate path that is rarely tested. |
| Syncing card states, the newest one winning | Reviews from one of two offline devices would be lost (see [Sync-ready data](#sync-ready-data)). |
| A sync engine, such as PowerSync, ElectricSQL, Replicache or Dexie Cloud | Each adds a service or a second database next to the backend's PostgreSQL, for what is one log that only grows. |
