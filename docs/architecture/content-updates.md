---
type: Explanation
title: Content updates
description: How notablia finds new versions of a user's sources, compares them with the accepted copy, flags big changes, and accepts updates by hand or automatically.
status: draft
tags: [architecture, sources, updates, feed]
---

# Content updates

A source changes whenever its author publishes again.
notablia notices the new version, shows the user what changed, and switches the user's devices to it once the user accepts it, or at once for a source that updates automatically.
Nothing changes behind the user's back, and progress survives edits ([Vision](../vision.md#content-updates-and-reconciliation)).
[Keep your content up to date](../guide/sources/content-updates.md) describes what users see; pausing and removing a source are in [Sources](./sources.md#pause-and-remove).

## Terms

| Term | Means |
| --- | --- |
| Accepted copy | The version a subscription accepts (`subscriptions.accepted_version_id`). The user's devices learn from it. |
| Newest version | The version the last successful read of a feed stored, by the current reader (`feeds.newest_version_id`, DATA-5), or for a source from a file the version of its last file (HOST-7). |
| Update | The difference between a subscription's accepted copy and its feed's newest version, when it holds at least one new, changed or removed item (UPD-5). |
| Big change | A changed item whose tested text was mostly rewritten (UPD-9). |

## How an update reaches the user

```mermaid
sequenceDiagram
    participant App
    participant Fn as Source function (Lambda)
    participant Feed as Feed host
    participant DB as Data API (Postgres)
    App->>Fn: POST /check with the user's JWT
    Fn->>DB: the user's feeds not checked for an hour
    Fn->>Feed: GET url (If-None-Match, If-Modified-Since)
    Feed-->>Fn: 304, or learn.json
    Fn->>DB: store the version, set the feed's newest version
    Fn->>DB: accept silent and automatic updates of the user's subscriptions
    Fn-->>App: done
    App->>DB: read subscriptions and newest versions
    App->>App: compare with the accepted copy (@notablia/feed)
    App->>App: Today line, Library label, updates panel
    App->>DB: on Update: set the accepted version (as the user)
    App->>DB: download the version's items (DEV-5)
```

1. The app asks the source function to check the user's sources (UPD-1).
2. The function reads each feed that nobody checked within the hour, conditionally, and stores a new version like a preview does ([Sources](./sources.md)).
3. For the calling user's subscriptions, it accepts at once what needs no decision: a newer version without any new, changed or removed item (UPD-6), and the newest version of a source that updates automatically (UPD-17).
4. The app reads the subscriptions, compares each accepted copy that differs from its feed's newest version, and shows the updates that are left (UPD-19 to UPD-22).
5. The user selects **Update**. The app sets the subscription's accepted version, as the user, and every device downloads it (DEV-5).

**Where the comparison runs:** in `@notablia/feed`, plain TypeScript with no AWS code.
The source function runs it to find silent updates (UPD-6), and the app runs it to show the changes and flag big changes, which depend on the user's cards (UPD-9).
The same code runs in a source's build from M9, to write a changelog into each pull request.

## Rules

### Checking for updates

| ID | Rule |
| --- | --- |
| UPD-1 | Once the device has loaded the account's data (SYNC-9), the app asks the source function to check the user's sources (`POST /check`) at start with a connection, when it becomes visible again and when the browser reports that it is back online, at most once every 10 minutes. A check never waits for anything else, never blocks the home page, and fails silently without a connection. |
| UPD-2 | The function fetches each feed with an address that the user subscribes to and that no check fetched in the last hour, whichever user asked, and each feed whose newest version has an older reader (DATA-5), whatever its age, though not twice within a minute. It fetches at most 4 feeds at a time under the rules of a preview (SRC-2 to SRC-4), and starts another 4 only while a whole fetch still fits in its first 20 seconds; feeds it didn't reach are fetched by the next check. Checks don't count towards the preview limit (SRC-5). |
| UPD-3 | The function sends the `ETag` and `Last-Modified` of the feed's last successful fetch as `If-None-Match` and `If-Modified-Since`. A `304 Not Modified` counts as a successful fetch of the newest version. A `200` is checked like a preview (FEED-1 to FEED-7) and stored with `store_feed_version`; its version becomes the feed's newest version. A feed with the same content hash and reader gives the same version again (DATA-5). |
| UPD-4 | A failed fetch, for any reason of SRC-13 to SRC-17, keeps the feed's newest version and records the reason and when the failures began. The next successful fetch clears them. |
| UPD-24 | The function runs at most one check per user a minute, whichever device asks. A check asked for within a minute of the last one that ran answers 429 `rate-limited` and does nothing; the app treats it like any failed check (UPD-1). The minute is counted in the database (`source_checks`), so every instance of the function sees the same count. |

**Why on app open, not on a schedule:** a feed nobody opens the app for needs no fetch, and there is no scheduler to run, pay for and watch.

**Why UPD-24:** UPD-1's ten minutes hold only in the app. Anyone with a session can call `POST /check` directly, and every check compares the user's pending versions and runs the cleanup of DATA-7 across all feeds. A minute per user bounds that work, and leaves room for a user's devices, which ask on their own clocks.
The hour per feed (UPD-2) bounds how often a host is fetched, however many users subscribe and however often they open the app.
A source's CI can tell notablia about a new version directly with M9.

### Comparing versions

| ID | Rule |
| --- | --- |
| UPD-5 | Comparing the accepted copy with the newest version goes by item ID within the source: an item only in the newest version is **new**, one only in the accepted copy is **removed**, and one in both with a different revision or policy is **changed**. Every other item is unchanged. Items that can't be learned yet (FEED-5) are in neither version, so they don't count. |
| UPD-6 | A newer version without any new, changed or removed item, such as one that only changes the order, the items' links or the source's title, author, homepage, description, license or credits, is accepted by the check for the calling user's subscriptions, without asking. |
| UPD-7 | A subscription has an update when its feed's newest version differs from its accepted copy. The device keeps each update's version and counts with the source, so the line in **Today**, the **Update** label in **Library** and the updates panel work offline. It compares a version once, when it first reads it; its count of big changes follows the cards of that moment, and the changes view (UPD-22) counts them again. |
| UPD-8 | The changes of a changed item are each field of its content that differs (KIND-9), with its old and its new value, and a changed policy, such as "To memorize → For reference". A sound has no words of its own, so it shows as "The recording until now" and "A new recording". A picture shows the same way, as "The picture until now" and "A new picture", because the device has only the files of accepted versions (MEDIA-10). If only its description changed, the two descriptions show. In a lesson's text, a picture shows as "Picture: …" with its description, or "New picture: …" when it is another one. The entries of a list and the statements of a comparison show one below the other, each with its detail or its side, a diagram's boxes one below the other its arrows as "Browser → CDN: HTTPS", its `type` as "Flow" or "Exchange", and its `hide` as "Asks for: CDN, Database", or "Asks for: all boxes" and "Asks for: all texts" without it, and a changed `ordered` as "In an order" or "In no order". |

### Big changes and starting over

| ID | Rule |
| --- | --- |
| UPD-9 | A changed item is a **big change** when the user has learned it, it has a card for at least one of its skills, and the words of its tested fields (KIND-9), those of a list's entries, a comparison's statements and a diagram's boxes and arrows included, keep less than half of their text: after lowercasing and removing Markdown syntax and punctuation, twice the length of the longest common sequence of words, divided by the number of words of the old and the new text together, is below 0.5. A quote, a reference item and an item not learned yet are never a big change: there is no progress to start over. A marked item isn't either (SCH-26): it never starts over by itself. |
| UPD-10 | In the changes view, every changed item whose content changed and that has a card offers **Start over**, switched on for a big change and off for the others. **Update** starts over exactly the items switched on. **Update** in the updates list and **Update all** start over the big changes. A marked item's switch is off, and switched on it takes the mark away too (UPD-11, SCH-30). |
| UPD-11 | Starting over an item records a **reset event** for each of its skills: its own ID (UUIDv7), the skill, the revision the user learns from now on (with an update, the new one), when, and the device's offset from UTC (DEV-13). Replaying a skill starts after its last reset event (SCH-16), so the skill is new again. It comes back among the new items in feed order (SCH-6), and counts towards **New items per day** when it is first rated again (SCH-7). For a marked skill, it records an **unmark event** too (SCH-30), so the item comes back unmarked. The earlier events stay in the log. Starting over from a source's list works the same way (SCH-32), and a lesson has reset events, too (CRS-20). |

**Why words, not characters:** a fixed typo or a reworded sentence keeps most words, while a rewritten explanation keeps few.
A long common sequence of words rewards text that stayed where it was.

**Why only learned items:** a big change matters because the user remembers the old text.
An item not started yet simply shows its new text when it comes up.

**Why a marked item is never a big change (UPD-9):** the user said they know it, whatever its text says now, and it doesn't come up to be asked.
Starting it over would bring it back for good, against what the mark says.

### Accepting

| ID | Rule |
| --- | --- |
| UPD-12 | **Update** sets the subscription's accepted version to the version the user saw, through the Data API as the user, only if the subscription still accepts the copy the comparison started from. Then the app records the reset events (UPD-11) and downloads the version (DEV-5). If another device accepted something else meanwhile, nothing changes, and the app reads the subscription again and shows what is left. |
| UPD-13 | Each accepted update records on the subscription when, and how many items were new, changed and removed, which the source's panel shows ("Updated 12 December: 3 new, 2 changed, 1 removed."). |
| UPD-14 | Accepting needs a connection. Without one, **Update** and **Update all** are disabled, and the panel says "You're offline. Updating needs a connection." |
| UPD-15 | Accepting on one device switches every device of the user, each at its next read of the subscriptions (DEV-5). A session that runs keeps its cards (DEV-7). |
| UPD-16 | After an update, new items join the new items in feed order (SCH-6). Changed items keep their cards, marks and events, unless they were started over, and show their new content from the next session on; a changed policy follows KIND-8. Search and the source list follow the accepted version on the device (DEV-6, SRC-35). Removed items leave sessions and Today's counts too, but their cards, marks and events stay: an item that comes back with the same ID in the same source has its progress and its mark back, so a marked one is left out again (SCH-26). |

### Updating automatically

| ID | Rule |
| --- | --- |
| UPD-17 | A subscription to a feed with an address has **Update automatically**, off when it is added; a source from a file or an agent has none (HOST-10), and one from a repository has it switched on, with each upload in place of a check (UP-11). While it is on, each check accepts the feed's newest version for it, with no item started over, and records it (UPD-13). Switching it needs a connection, and it applies to all of the user's devices. |

**Why automatic updates start nothing over:** starting over is a decision about the user's progress, and an automatic update has nobody to ask.
The user who wants to decide keeps the switch off.

### What the user sees

| ID | Rule |
| --- | --- |
| UPD-18 | A source with a waiting update has an **Update** label on its card in **Library**. **Today** has lines for new sources from agents (HOST-19) and waiting updates (UPD-19), as in HOME-10. |
| UPD-19 | Below **Your cards** and the next lesson (CRS-14), the lines in **Today** stand side by side, with new sources from agents first (HOST-19). While an update waits that wasn't put off, its line says "An update for How notablia works" or "Updates for 2 sources", with **Review** and **Later**. It never shows during a session, and it doesn't move the counts or **Start learning**. |
| UPD-20 | **Later** puts off the updates on the line: their versions are kept on the device, and the line comes back only when a source gets a newer version. **Later** works offline and is not synced. The **Update** label stays on each source's card. |
| UPD-21 | **Review** opens the updates panel. It lists each source with an update: its title, "3 new, 2 changed, 1 removed", with only the parts that aren't zero, "1 big change starts over." when there are big changes, **Show changes** and **Update**. With two or more sources it starts with **Update all**. An updated source leaves the list, and a notice says "How notablia works is up to date."; with none left, the panel says "Everything is up to date." with **Back to the home page**. |
| UPD-22 | **Show changes** opens the changes view of one source in the panel, with **Back**: the sections **New**, **Changed** and **Removed**, each with its count and leaving out empty ones. Each item shows its name, or a quote's first line, and opens in place: a new item shows its content, a changed item its changes (UPD-8), each old and new value labelled **Before** and **Now**. A changed item's **Start over** switch (UPD-10) sits on its row, with "Big change" for big changes. **Removed** starts with "Your progress on these items is kept. If one comes back, so does its progress." The view ends with **Update**, which returns to the panel content it was opened from, with the notice of UPD-21. Reading the new version needs a connection; without one, the view says "You're offline. Showing changes needs a connection." |
| UPD-23 | When a source's fetches have failed for more than a day (UPD-4), its panel says "notablia couldn't check this source for updates since 3 December." followed by the reason in the words of SRC-13 to SRC-17, such as "The server answered 404 Not Found." or "This feed uses a newer format than notablia understands yet.", and "Your items stay as they are." |

**Why a line, not a popup:** a dialog at start would stand between the user and **Start learning** every time a source changes.
The line waits below **Your cards** and the next lesson, and **Later** hides it until there is something new.

**Why a day before an error shows (UPD-23):** hosts fail for minutes now and then.
A message after every failed fetch would worry the user about something that fixes itself.

## Storage

- `feeds` gets the newest version, the validators of the last fetch, when it was last fetched, and the failure and since when ([Data model](./data-model.md)).
- `subscriptions` gets **Update automatically**, the pause ([Sources](./sources.md#pause-and-remove)) and the last update's date and counts. Users update these columns and the accepted version of their own subscriptions (DATA-3).
- Reset events go into `learning_events` like reviews, and sync like them ([Sync](./sync.md)). So do the unmark events recorded before those of a marked item (SCH-30).
- The device keeps each source's update (version and counts) and the version put off with **Later** in its `sources` table ([Device data](./device-data.md)).

## How the rules are checked

- Unit tests in `packages/feed` check the comparison (UPD-5), silent versions (UPD-6), the changed fields and policies (UPD-8), and the measure of big changes with its edges: the same text, a typo, a reordered sentence, a rewrite, empty fields, and items without cards (UPD-9).
- Unit tests of the app check that a marked item is never a big change, whatever the rewrite, and that its **Start over** is off; switched on, the update records the unmark events before the reset events, and the item comes back unmarked among the new items (UPD-9 to UPD-11, SCH-30). An update that doesn't start it over keeps its mark (UPD-16).
- Unit tests in `packages/sources` check, with a stubbed server and store, which feeds a check fetches (UPD-2), the conditional requests and a `304` (UPD-3), the recorded failures (UPD-4), and which subscriptions it accepts (UPD-6, UPD-17), and that a check within a minute of the last one answers 429 and does nothing (UPD-24).
- Unit tests in `packages/scheduler` check that replay starts after the last reset event, and that a started-over item is new again and counts towards the daily limit when it is first rated (UPD-11).
- Unit tests of the app check when checks run (UPD-1), the stored updates and counts (UPD-7), the Start over defaults (UPD-10), the conditional accept and the reset events it records (UPD-12), the outcomes for new, changed and removed items (UPD-16), **Later** (UPD-20), and each line and notice (UPD-18 to UPD-23).
- An end-to-end test accepts an update that rewrites a marked word: the word isn't started over and stays marked, so no session shows it. Then it switches **Start over** on for that word and accepts another update, and finds the word back among the new items, unmarked (UPD-9 to UPD-11).
- End-to-end tests against the local stack serve a feed, add it, serve a changed version, and accept it: the line in **Today**, the label in **Library**, the updates panel, the changes view with a big change started over, and progress kept for the other changed items. Another switches on **Update automatically** and sees the version arrive without a decision, and a third removes an item and brings it back with its progress (UPD-15, UPD-16).
- An end-to-end test against the local stack asks for a second check within a minute and gets 429 with no fetch, and users can neither call `record_source_check` nor reach `source_checks` (UPD-24, DATA-1).
- Ladle stories of the updates panel and its components show every state in both themes.

## Trade-offs

- **An update shows only after the app is opened.** Until a user opens notablia, nobody fetches their feeds. With M9, a source's CI can announce a new version. A source from a file gets its new versions from the files the user chooses, and shows them at once ([Hosted sources](./hosted-sources.md), HOST-7).
- **A second device within a minute checks nothing.** Its request answers 429 (UPD-24); it still reads what the first device's check stored, or the result arrives with its next check.
- **A host is fetched at most once an hour.** An author who publishes twice within an hour sees the second version arrive up to an hour later.
- **The comparison runs on each device.** Each device downloads the newest version's item list to compare it. That is the list it downloads anyway when the user accepts.
- **Automatic updates keep all progress,** even on a big change (UPD-17).
- **Later stays on its device.** A user who puts off an update on one laptop still sees the line on another.

## Not chosen

| Option | Why not |
| --- | --- |
| A scheduled check of every feed, such as hourly | A scheduler to run and pay for, and fetches of feeds whose users never look. Checking on open finds every update a user can see. |
| A dialog at start | It stands between the user and **Start learning**. See UPD-19. |
| Comparing in the database | A second implementation next to the one source builds need, in SQL. Big changes depend on the user's cards, which only the device knows. |
| Starting big changes over without asking | Some rewrites keep the meaning, and the user knows best whether they still remember it. |
| Resetting by deleting the item's events | The event log only grows (DEV-3); a reset event keeps the history and syncs like any other event. |
| Syncing **Later** | A column and a write for a reminder that a single click dismisses again. |
