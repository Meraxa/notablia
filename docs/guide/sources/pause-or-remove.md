---
type: How-to
title: Pause or remove a source
description: Stop a source's items from coming back for a while, or for good, and what happens to your progress.
status: draft
tags: [guide, sources]
---

# Pause or remove a source

Sometimes a source is too much for now: an exam is over, a busy month starts, or a topic no longer matters to you.
Pause a source to take a break from it, or remove it when you are done.
Either way, your progress is kept.

## Open a source

On the **Sources** tab, select a source.
Its screen shows:

- its author, its homepage and the address of its feed
- how many items it has, by [learning policy](../content/learning-policies.md)
- whether it is paused, and an update waiting for it (see [Keep your content up to date](./content-updates.md))
- when it was last updated, and what changed
- **Update automatically**, **Pause** or **Resume**, and **Remove**

![The screen of Notes on security: by Sam Example, its homepage example.com, its feed address and "4 items: 4 to memorize.", then "Updated 23 December: 1 new, 2 changed.", Update automatically switched off, Pause and Remove](./images/source.png)

## Pause a source

1. On the source's screen, select **Pause**.
2. Choose how long: **For a week**, **For a month** or **Until I resume**.

![Pause Notes on security? Its items leave your sessions until the pause ends. Your progress waits. With For a week, For a month, Until I resume and Cancel](./images/pause.png)

While a source is paused:

- its items don't come up in your sessions, and Today doesn't count them
- it starts no new items, and its quotes aren't drawn
- **Search** still finds its items
- notablia still checks it for updates

The pause ends on its own after a week or a month, even offline, or when you select **Resume**.
The source's screen says "Paused until 19 December", or "Paused until you resume".

### When the pause ends

Your cards keep their schedule during a pause: they don't wait for you.
Cards that fell due while the source was paused are due when it resumes, and come back with your usual sessions.
After a long pause you may find more reviews than usual for a few days.

When all your sources are paused, Today says "Nothing to learn right now." and "All your sources are paused."

## Remove a source

1. On the source's screen, select **Remove**.
2. notablia asks "Remove How notablia works?". Select **Remove**.

The source's items leave your sessions, Today and Search, on all your devices.
You are back on **Sources**, which says "How notablia works was removed."

### Your progress is kept

Removing a source keeps your progress.
If you add the same address again ([Add a source by URL](./add-a-source.md)), its items come back with their progress, as if you had never removed it.

A source from a file, an agent or your repository is different: it has no address to add again, so removing it deletes it with your progress, after notablia offers to export it ([Add a source from a file](./add-from-a-file.md#remove-it-for-good)).

To delete your progress for good, delete your account ([Export your data and delete your account](../account/export-and-delete.md)).

## Offline and on several devices

Pausing, resuming and removing need a connection.
Offline, the source's screen says "You're offline. Changing a source needs a connection."

What you change reaches your other devices the next time they are online.
A session that is running there keeps its cards.

How pausing and removing work inside is described in [Sources](../../architecture/sources.md#pause-and-remove).
