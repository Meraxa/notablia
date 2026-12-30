---
type: Explanation
title: Progress file
description: What the file with a copy of the user's progress holds, how the app makes it on the device, and how its answers can be stored in an account again.
status: draft
tags: [architecture, export, progress, events]
---

# Progress file

The user can save everything they have learned as a file.
It is their own copy: notablia's database has no backup ([Infrastructure](./infrastructure.md#no-database-backup)), and a file outlives the app.
[Download your progress](../guide/account/download-your-progress.md) in the user guide describes what users see.

## Rules

| ID | Rule |
| --- | --- |
| PROG-1 | The panel **Settings** has a card **Your progress** below the settings: "Save a copy of everything you've learned as a file." with **Download your progress**. While the file is made, the button says "Preparing your file…". If that fails, the card says "The file couldn't be made. Please try again." |
| PROG-2 | The app makes the file from the local database only, so it works offline (DEV-1). It holds every learning event on the device, also those not saved to the account yet and those set aside (SYNC-13). |
| PROG-3 | The file is JSON, named after the day on the device, such as `notablia-progress-2026-12-26.json`. It holds the format's number, when it was made, the user's sources with their ID, title and address, the settings the user changed, and the events, oldest first. |
| PROG-4 | Each event has the fields that `save_learning_events` takes ([Data model](./data-model.md)), with the same names and values. So the events can be stored in an account again, without being converted. |
| PROG-5 | The file holds no email address, no access token, no content of an item, no sounds or pictures and no search history. |
| PROG-6 | Every mark and every taking back is in the file like the other events (SCH-25, SCH-30), so that a file stored again brings the marks back with the cards. |

## The format

```json
{
  "format": 1,
  "madeAt": "2026-12-26T18:30:00.000Z",
  "sources": [
    { "id": "6f1c…", "title": "English vocabulary", "url": null }
  ],
  "settings": { "new-per-day": 15 },
  "events": [
    {
      "id": "01942f…",
      "kind": "review",
      "skill_id": "6f1c…/kitchen/board-game/understand",
      "revision": "sha256:…",
      "rating": 3,
      "feedback": null,
      "shown_at": "2026-12-26T18:01:12.000Z",
      "answered_at": "2026-12-26T18:01:20.000Z",
      "utc_offset": 60
    }
  ]
}
```

- `url` is `null` for a source without an address, such as one from a repository.
- A skill's ID starts with its source's ID (KIND-7), so each event names its source, item and direction. Events of removed sources whose progress is kept (SRC-23) name a source that isn't in `sources`.
- Card states aren't in the file: they are computed from the events (SCH-16).
- A mark and its taking back have the kind `mark` or `unmark` (SCH-25), `null` for the rating and the feedback, and both times when it happened.
- An event takes about 330 bytes, so 50,000 of them make a file of about 16 MB.

**Why only events:** they are the one thing nothing else can bring back.
Sources come back from their address, their repository or their own export (HOST-11).

## Storing a file again

There is no import in the app.
If an account's data is ever lost, the maintainer stores the file's events again with `save_learning_events`, up to 500 in one call, signed in as the user:

1. **The sources come first,** because the backend skips events of a feed it doesn't have (SYNC-2). A source with the same ID needs nothing. A source that was added again has a new ID: replace the old one at the start of each `skill_id`.
2. **The events follow, oldest first.** An event the account already has is stored once, so a file can be stored twice. When a call is refused, one of its events can't be read: store it again in halves until that event is alone, and leave it out, as the app does (SYNC-13).
3. **Every device signs out and in again.** A device remembers the highest event number it has seen (SYNC-5), and after a loss the account counts from 1 again. Signing in loads everything anew (SYNC-9). A device with answers that aren't in the file downloads its own file first.

## How the rules are checked

- Unit tests of the app check the file's content, its name and what it leaves out (PROG-2 to PROG-5), and that a mark and its taking back are in it with their kind and `null` for the rating and the feedback (PROG-6). Stories show the card in each state (PROG-1).
- An end-to-end test learns offline, downloads the file, stores its events in a second account that has the same source, and finds the same cards due there (PROG-2, PROG-4).

## Not chosen

| Option | Why not |
| --- | --- |
| An import in the app | It would be needed once, if ever, and has to deal with sources that got a new ID. The way above is enough while the maintainer knows every user. |
| CSV | Settings, sources and events don't fit one table. A spreadsheet can still read the events from JSON. |
| Making the file on the backend | It wouldn't work offline, and answers that aren't saved yet would be missing: the very ones a copy matters for. |
