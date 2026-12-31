---
type: How-to
title: Pause or remove a source
description: Stop a source's items from coming back for a while, or for good, start over with it, and what happens to your progress.
status: draft
tags: [guide, sources]
---

# Pause or remove a source

Sometimes a source is too much for now: an exam is over, a busy month starts, or a topic no longer matters to you.
Pause a source to take a break from it, or remove it when you are done.
Either way, your progress is kept.
To learn everything in it from the beginning instead, start over with it.

## Open a source

Select the source's card in **Library**. Its panel shows:

- its author, its homepage and the address of its feed
- how many items it has, by [learning policy](../content/learning-policies.md)
- whether it is paused, and an update waiting for it (see [Keep your content up to date](./content-updates.md))
- **Learn**, an offer of extra new items, or when its next review comes, if it has one (see [Run a session](../learning/run-a-session.md))
- when it was last updated, and what changed
- **Update automatically**, **Pause** or **Resume**, **Start over** if you've learned something in it, and **Remove**

![The Notes on security panel: author, homepage, feed address, item count, Learn, the last update, Update automatically, Pause and Remove](./images/source.png)

Select **Close**, press Escape or click beside the panel to close it.

## Pause a source

1. In the source's panel, select **Pause**.
2. Choose how long: **For a week**, **For a month** or **Until I resume**.

![The Pause Notes on security? dialog over the source panel, with For a week, For a month, Until I resume and Cancel](./images/pause.png)

While a source is paused:

- its items don't come up in your sessions, and **Your cards** doesn't count them
- its panel has no **Learn** or offer of extra new items
- it starts no new items, and its quotes aren't drawn
- search still finds its items
- notablia still checks it for updates

The pause ends on its own after a week or a month, even offline, or when you select **Resume**.
The source's card in **Library** says **Paused**. Its panel says "Paused until 19 December" or "Paused until you resume".

### When the pause ends

Your cards keep their schedule during a pause: they don't wait for you.
Cards that fell due while the source was paused are due when it resumes, and come back with your usual sessions.
After a long pause you may find more reviews than usual for a few days.

When all your sources are paused, **Your cards** says "All your sources are paused."

## Start over with a source

After a long break, or when you want to work through a course once more, you can learn a source from the beginning.

1. In the source's panel, select **Start over**.
2. notablia asks "Start over with English vocabulary?" and says how much is lost, such as "306 items lose their schedule and are new again." This can't be undone. Select **Start over**.

![The Start over with English vocabulary? dialog over the source panel, with what is lost, Cancel and Start over](./images/start-over.png)

- Every item you've learned is new again. The items come back a few a day, as many as **New items per day** allows ([Settings](../account/settings.md)).
- A course's lessons are unfinished again, so you work through it from the first one ([Work through a course](../learning/courses.md)).
- Items you marked **Never ask again** stay marked: you still know them. To learn them again too, [select them in the source's list](./browse-items.md#mark-many-items-at-once).
- Quotes come back as before.
- Your [statistics](../learning/statistics.md) of past days don't change.

A paused source stays paused.
A source with only quotes or reference items has no **Start over**, because there is nothing to recall.
To start over with some items only, select them in the source's list.

## Remove a source

1. In the source's panel, select **Remove**.
2. notablia asks "Remove How notablia works?". Select **Remove**.

The source's items leave your sessions, **Your cards** and search results on all your devices.
The panel closes and **Library** says "How notablia works was removed."

### Your progress is kept

Removing a source keeps your progress.
If you add the same address again ([Add a source by URL](./add-a-source.md)), its items come back with their progress, as if you had never removed it.

A source from a file, an agent or your repository is different: it has no address to add again, so removing it deletes it with your progress, after notablia offers to export it ([Add a source from a file](./add-from-a-file.md#remove-it-for-good)).

To delete your progress for good, delete your account ([Export your data and delete your account](../account/export-and-delete.md)).

## Offline and on several devices

Pausing, resuming and removing need a connection. **Learn** and **Start over** work offline.
Offline, the source's panel says "You're offline. Changing a source needs a connection."

What you change reaches your other devices the next time they are online.
A session that is running there keeps its cards.

How pausing, removing and starting over work inside is described in [Sources](../../architecture/sources.md#pause-and-remove).
