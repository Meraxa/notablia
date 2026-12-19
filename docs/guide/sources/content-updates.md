---
type: How-to
title: Keep your content up to date
description: See what changed in your sources, and accept updates now, later or automatically.
status: draft
tags: [guide, sources]
---

# Keep your content up to date

Your sources change: an author fixes a typo, rewrites an explanation, adds new notes or deletes old ones.
notablia notices each new version, shows you what changed, and changes nothing until you accept it.
Your progress stays with every item that changes, unless you choose to start it over.

## How notablia notices

Each time you open notablia with a connection, it checks your sources for new versions.
It looks at each source at most once an hour, so a version an author published a moment ago can take up to an hour to arrive.
Checking happens in the background: Today shows up at once and you can start learning.

A newer file you choose, and a change your coding agent writes, arrive at once, without a check ([Add a source from a file](./add-from-a-file.md), [Add content with an agent](../authors/add-content-with-an-agent.md)).

## See what's waiting

When a source has a new version, notablia tells you in two places:

- **Today** says "An update for How notablia works", or "Updates for 2 sources", below the Learn button, with **Review** and **Later**.
- The **Sources** tab gets a dot, and the source's row says "Update available".

Updates never interrupt a session, and they don't move **Learn**: you can learn first and look at them afterwards.

![Today with 0 to review, 2 new and Learn, and below it "An update for Notes on security" with Review and Later; the Sources tab has a dot](./images/today-updates.png)

## Review an update

1. On **Today**, select **Review**.
   **Updates** lists each source with a new version and what it brings, such as "3 new, 2 changed, 1 removed".
2. Select **Show changes** to see them item by item:
   - **New:** the items the version adds. Select one to read it.
   - **Changed:** the items whose text or policy changed. Select one to see each changed part, **Before** and **Now**.
   - **Removed:** the items the version no longer has.
3. Select **Update** to accept the version.
   Your devices switch to it, and its changes count from your next session on.

With updates for several sources, **Update all** accepts them all at once.

You can also update a source from its own screen: select it on the **Sources** tab (see [Pause or remove a source](./pause-or-remove.md#open-a-source)).

![Updates: Notes on security with "1 new, 2 changed" and "1 big change starts over.", Show changes and Update](./images/updates.png)

![Changes in Notes on security: New (1) with Zero trust; Changed (2) with Threat model opened, marked Big change, its explanation Before and Now and Start over switched on; then Least privilege, and Update](./images/changes.png)

## Put an update off

Select **Later** on Today.
The line goes away until a source gets another new version.
The dot on **Sources** stays, so you can still find the update there.

**Later** applies to this device only: your other devices still show the line.

## What happens to your progress

| Item | After the update |
| --- | --- |
| New | Joins your new items, in the order the author wrote them, at most **New items per day** a day ([Settings](../account/settings.md)). |
| Changed | Keeps its progress, and shows its new text the next time it comes up. |
| Changed a lot | Starts over, unless you keep its progress (see below). |
| Removed | Leaves your sessions and Search. Its progress is kept: if the author brings it back, its progress comes back too. |
| Moved between [learning policies](../content/learning-policies.md) | Follows its new policy. An item that becomes a reference item leaves your sessions and keeps its progress for when it comes back. |

### Big changes

A change is a **big change** when most of an item's text was rewritten, and you have already learned the item.
You remember the old text, so its progress no longer says much about the new one.

In **Show changes**, a big change is marked "Big change", and its **Start over** switch is on.
Switch it off to keep the item's progress.
You can switch **Start over** on for any other changed item you have learned, too.

An item you start over is new again.
It comes back with your new items, and its old answers stay in your history.

**Update** and **Update all** on the Updates screen start the big changes over, as "1 big change starts over." says next to the source.
To keep their progress, open **Show changes** first.

## Update automatically

To accept every new version of a source without reviewing it:

1. On the **Sources** tab, select the source.
2. Switch on **Update automatically**.

From then on, notablia accepts each new version of that source as soon as it finds one, on all your devices.
Automatic updates keep the progress of every changed item, big changes included.
The source's screen says when it was last updated and what changed: "Updated 12 December: 3 new, 2 changed, 1 removed."

## Offline and on several devices

You need a connection to check for updates, to show the changes and to update.
Offline, the Updates screen still lists what is waiting, and says "You're offline. Updating needs a connection."

An update you accept on one device reaches your other devices the next time they are online.
A session that is running there keeps its cards, and the update counts from the next session.

## If notablia can't check a source

When notablia hasn't been able to load a source for more than a day, the source's screen says so, for example "notablia couldn't check this source for updates since 3 December. The server answered 404 Not Found. Your items stay as they are."

| Reason | What to do |
| --- | --- |
| The server can't be found, didn't answer or answered with an error | Nothing, if it is temporary: notablia keeps trying. If the source moved, remove it and add its new address ([Pause or remove a source](./pause-or-remove.md)). |
| The feed now has errors | If it is your feed, fix the error and publish again. Otherwise tell its author. |
| The feed uses a newer format than notablia understands yet | Wait for notablia to update: it does so on its own. |
| The feed got too big | The author needs to split it into several sources. |

You keep learning the version you have meanwhile.

How content updates work inside is described in [Content updates](../../architecture/content-updates.md).
