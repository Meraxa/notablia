---
type: Reference
title: Settings
description: New items per day, quotes per day and cards per session, and how your settings reach all your devices.
status: draft
tags: [guide, account]
---

# Settings

Your settings are on the **Account** tab, below your account.
They belong to your account, so your phone and your desk learn the same way.
Below them, **Your progress** saves a copy of what you've learned ([Download your progress](./download-your-progress.md)), and **Access tokens** lists the tokens that let coding agents write sources into notablia ([Add content with an agent](../authors/add-content-with-an-agent.md#create-an-access-token)).

| Setting | What it does | Values | Default |
| --- | --- | --- | --- |
| **New items per day** | How many new items you can start each day, over all your sources. A word counts once for each direction ([Vocabulary](../content/vocabulary.md)) | 0 to 50 | 10 |
| **Quotes per day** | How many quotes come back each day (see [Resurfacing quotes](../content/resurfacing-quotes.md)) | 0 to 10 | 3 |
| **Cards per session** | How many cards a session has before it offers **Keep going** (see [Run a session](../learning/run-a-session.md)) | 5 to 100 | 20 |

![The Account screen: Signed in as and the email address, whether your progress is saved, Sign out, and the Settings New items per day 10, Quotes per day 3 and Cards per session 20, each with − and +, then the top of Access tokens](./images/settings.png)

## Change a setting

Select **−** or **+** next to a setting.
The change is saved at once; there is no **Save** button.

- **New items per day** and **Quotes per day** apply to today at once. If you lower **Quotes per day**, the quotes you already saw today count towards the new number.
- **Cards per session** applies from your next session.
- Setting **New items per day** to 0 pauses new items, for example to catch up on reviews. Setting **Quotes per day** to 0 pauses quotes.

## On several devices and offline

You can change settings offline.
The change applies on this device at once and reaches your account the next time the device is online.
Your other devices pick it up the next time they start or come back online.

If you change the same setting on two devices while one of them is offline, the change you made last wins.

How settings are stored is described in [Settings](../../architecture/settings.md).
