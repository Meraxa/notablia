---
type: Explanation
title: Settings
description: The settings a user can change, their limits, and how they are kept on the account and on every device, also offline.
status: draft
tags: [architecture, settings, sync, offline]
---

# Settings

Settings belong to the account, so the user's laptops learn the same way.
They are kept on the device too, because learning never waits for the backend ([Device data](./device-data.md), DEV-1).
[Settings](../guide/account/settings.md) in the user guide describes what users see.

## The settings

| Setting | Name | Values | Default | Used by |
| --- | --- | --- | --- | --- |
| New items per day | `new-per-day` | 0 to 50 | 10 | SCH-7 |
| Quotes per day | `quotes-per-day` | 0 to 10 | 3 | RES-1 |
| Cards per session | `session-size` | 5 to 100 | 20 | SCH-9 |

A new setting is a new name with its default; nothing else changes.

**New items per day** is one limit over all sources (SCH-7).
Asking for extra new items in a session of one source leaves the setting unchanged, even if it is 0 (SCH-21, SCH-22).

## Rules

| ID | Rule |
| --- | --- |
| SET-1 | A setting the user never changed has its default. A value outside its range can't be chosen in the app, and the backend refuses it. |
| SET-2 | Each setting is stored with the time it was last changed, on the device and on the account. |
| SET-3 | The app reads settings only from the device. A change in the **Settings** panel applies on the device at once, also offline. A session already running keeps its size (SCH-9). |
| SET-4 | The app sends each change to the account as soon as it has a connection: at once, or at its next start or when the browser reports that it is back online. |
| SET-5 | At every start with a connection and when the browser reports that it is back online, the app reads the account's settings. For each setting, the more recent change wins, on the device and on the account (DEV-14). |
| SET-6 | **Settings** in the account menu opens the **Settings** panel (HOME-3), with the settings and the **Your progress** card (PROG-1). Settings are saved as soon as they change. There is no **Save** button. |

**Why per setting:** two devices that each change a different setting offline keep both changes.
Only a setting changed on both devices loses one change, the older one, which is what the user did last.

## Storage

- The backend keeps one row per user and changed setting in `settings` ([Data model](./data-model.md)). The database function `save_settings` stores each setting only if its change is more recent than the stored one, and checks its range, so a device that was offline for days can't undo a later change. It returns the account's settings, so the app sends its changes and reads the account's in one call.
- The device keeps the same in its `settings` table, with a mark for changes not yet sent ([Device data](./device-data.md)).
- Signing out deletes the device's settings with everything else (ACC-10); the account's stay.

## How the rules are checked

- Unit tests of the app check defaults and ranges (SET-1), that a change applies at once and offline (SET-3), when changes are sent (SET-4), and the merge in both directions (SET-5).
- End-to-end tests against the local stack check that `save_settings` keeps the more recent change and refuses values out of range (SET-1, SET-2, SET-5), and that a user reads and writes only their own settings.
- An end-to-end test opens **Settings** from the account menu and checks that a change shows at once and reaches the account. A later change on the account reaches the device at its next start (SET-3 to SET-6).

## Not chosen

| Option | Why not |
| --- | --- |
| Settings only on the device | Different laptops could learn with different limits, and the user would have to set everything twice. |
| The whole set of settings as one value, the newest winning | A change on one device would undo another device's change to a different setting. |
| Settings as events in the review log | A setting has no history worth replaying; the newest value per setting is all that counts. |
