---
type: Reference
title: Settings
description: New items per day, quotes per day and cards per session, and how your settings reach all your devices.
status: draft
tags: [guide, account]
---

# Settings

Select the button with your initial at the top right, then **Settings**.
Your settings belong to your account, so they apply on every device where you sign in.
Below them, **Your progress** lets you [download a copy of what you've learned](./download-your-progress.md).
For **Access tokens**, select **Agents and repositories** from the account menu ([Add content with an agent](../authors/add-content-with-an-agent.md#create-an-access-token)).

| Setting | What it does | Values | Default |
| --- | --- | --- | --- |
| **New items per day** | The usual limit on new items, shared across all your sources. A word counts once for each direction ([Vocabulary](../content/vocabulary.md)) | 0 to 50 | 10 |
| **Quotes per day** | How many quotes come back each day (see [Resurfacing quotes](../content/resurfacing-quotes.md)) | 0 to 10 | 3 |
| **Cards per session** | How many cards a session has before it offers **Keep going** (see [Run a session](../learning/run-a-session.md)) | 5 to 100 | 20 |

![The Settings panel over the home page: New items per day, Quotes per day and Cards per session, each with minus and plus buttons, followed by Your progress](./images/settings.png)

## Change a setting

Select **−** or **+** next to a setting.
The change is saved at once; there is no **Save** button.

- **New items per day** and **Quotes per day** apply to today at once. If you lower **Quotes per day**, the quotes you already saw today count towards the new number.
- **Cards per session** applies from your next session.
- Set **New items per day** to 0 to catch up on reviews without adding new items in your usual sessions. Set **Quotes per day** to 0 to pause quotes.

When you learn just one source, you can use all of the day's remaining new items for it.
You can also [ask for extra new items](../learning/run-a-session.md#learn-extra-new-items) without changing the setting, even when it is 0.

## On several devices and offline

You can change settings offline.
The change applies on this device at once and reaches your account the next time the device is online.
Your other devices pick it up the next time they start or come back online.

If you change the same setting on two devices while one of them is offline, the change you made last wins.

How settings are stored is described in [Settings](../../architecture/settings.md).
