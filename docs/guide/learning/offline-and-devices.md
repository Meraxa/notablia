---
type: How-to
title: Learn offline and on several devices
description: Learn without a connection, and continue on another device where you left off.
status: draft
tags: [guide, learning, sync, offline]
---

# Learn offline and on several devices

notablia keeps your sources and your progress on each device you use, so you learn without a connection, for example on a train.
Your progress is also saved to your account, so you can continue on another device where you left off: on the phone in the morning, at the desk in the evening.

## Learn offline

Once notablia has loaded your account on a device, everything works offline: the Today screen, sessions, Search and Settings.
What you do offline is saved on the device and reaches your account the next time you're online.

You need a connection only to sign in, to add a source, and for the first start on each device.

## Continue on another device

1. Open notablia on the other device and sign in with the same Google account (see [Create an account](../getting-started/create-an-account.md)).
2. The first time, notablia loads your sources and your progress from your account.
   The Today screen says "Loading your sources and progress from your account…" until they are on the device.
   This happens once on each device.
3. The Today screen then shows what is due, as on your other device.

If loading fails, for example because the connection dropped, the Today screen says "Couldn't load your sources and progress".
Select **Try again** once you're back online.

![The Today screen on a new device: the notablia wordmark and "Loading your sources and progress from your account…" with "This happens once on each device. Afterwards, notablia works offline.", without the tab bar](./images/first-load.png)

## What reaches your other devices

notablia saves your progress to your account on its own while the app is open: when you open it, a few seconds after each answer, when you come back to it, every few minutes, and when a session ends.
There is nothing to start by hand.

| What | Reaches your other devices |
| --- | --- |
| Your ratings and your feedback on quotes | Yes, with all the progress they make |
| Your sources | Yes |
| Your [settings](../account/settings.md) | Yes |
| Recently opened in [Search](../content/reference-items.md) | No, each device keeps its own |
| A session you're in the middle of | No, a session stays on the device you started it on |

A session that is running doesn't change when progress from another device arrives.
It keeps its cards, and the other device's progress counts from your next session on.

## See whether your progress is saved

The Account screen shows one line below your email address:

| Line | Means |
| --- | --- |
| "All your progress is saved to your account." | Your other devices can get everything you did here. |
| "Saving 12 reviews to your account…" | notablia is sending your latest answers. |
| "You're offline. 12 reviews will be saved to your account when you're back online." | Your answers wait on this device until you're online. |
| "12 reviews couldn't be saved to your account yet. notablia tries again in a few minutes." | Sending failed; notablia tries again on its own. |
| "2 reviews can't be saved to your account. They count only on this device." | Your account can't read these answers. Everything else is saved. notablia tries them again each time it starts. |

Feedback on a quote counts as a review in these lines.

![The Account screen offline: below the email address, "You're offline. 3 reviews will be saved to your account when you're back online.", then Sign out and the Settings](./images/account-sync.png)

## When something can't be saved

Short failures solve themselves, so notablia tells you only when you should know.

**Your account can't be reached for more than a day.**
The Today screen then says "Your progress hasn't been saved to your account since 24 December. 42 reviews are only on this device."
You can keep learning, and notablia keeps trying while it's open.
Don't sign out or delete the browser's data meanwhile, and [download your progress](../account/download-your-progress.md) to be safe.
If only your sources can't be read, it says "Your sources haven't been updated since 24 December."

![The Today screen: a line says since when your progress hasn't been saved to your account and how many reviews are only on this device, above what there is to learn today](./images/today-not-saved.png)

**Your device can't store an answer,** usually because it is full.
The card stays and says "This answer couldn't be saved on this device. Check that it has free space, and answer again."
Nothing is lost except that one answer, but free some space soon: on a completely full device, the browser can delete notablia's data.
What was saved to your account then comes back by itself.

![A card after an answer that couldn't be stored: the answer with a note that says so, and the ratings to answer again](./images/answer-not-saved.png)

**notablia shows "notablia ran into a problem."**
Select **Reload**. What you've learned is still on the device.

![The page after an error: "notablia ran into a problem", "What you've learned is still on this device." and the button Reload](./images/problem.png)

## Learn on two devices at the same time

You can learn on two devices without waiting for one to finish.
Everything you do on either one counts.

- **A card you review on both devices** before they synced keeps both reviews, in the order you made them. Its next review is planned from both.
- **New items per day and quotes per day** count across your devices: ten new items a day means ten in total.
  Only when both devices are offline at the same time can they each start new items, so you may get a few more that day.

## Sign out

When you sign out, notablia first saves what hasn't reached your account yet, and says "Saving your progress…" meanwhile.
It asks only if that fails, for example offline: "12 reviews haven't been saved to your account yet. If you sign out now, they are lost." with **Sign out anyway** and **Cancel**.
[Create an account](../getting-started/create-an-account.md#sign-out) describes what else signing out does.
