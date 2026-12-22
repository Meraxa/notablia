---
type: Tutorial
title: Create an account
description: Sign in with your Google account to create your notablia account; in the personal phase only invited Google accounts can.
status: draft
tags: [guide, getting-started]
---

# Create an account

You sign in to notablia with your Google account.
The first time you sign in, notablia creates your account.
There is no separate notablia password.

## Before you start

You need a Google account that has been invited.
notablia is in its personal phase, so Google lets only invited accounts sign in.
If yours isn't invited, Google shows "Access blocked" when you try.

## Sign in for the first time

1. Open [notablia.dev](https://notablia.dev).
   You see the sign-in screen:

   ![The sign-in screen: notablia, its tagline, the Continue with Google button and the note that notablia is invite-only](./images/sign-in.png)

2. Select **Continue with Google**.
3. Choose your Google account, or sign in to it.
4. Google warns that it hasn't verified the app.
   That is expected while notablia is invite-only: select **Continue**.
5. Google tells you that it shares your name, email address and profile picture with notablia.
   Select **Continue**.

You are back in notablia, on the [Today screen](../learning/today-screen.md).
As you have no sources yet, it offers to add one (see [Add your first source](./add-your-first-source.md)).

Your account now exists.
The **Account** tab opens the Account screen, which shows the email address you are signed in with and your [Settings](../account/settings.md):

![The Account screen: Signed in as and the email address, the line "All your progress is saved to your account.", the Sign out button, the Settings with New items per day, Quotes per day and Cards per session, the top of Access tokens, and the tab bar](./images/account.png)

Signing in again later works the same way and opens the same account.

If you cancel at Google, you are back on the sign-in screen with the note "Sign-in was cancelled."
Select **Continue with Google** to try again.

## Stay signed in

notablia keeps you signed in on each device until you sign out.
Only a device that hasn't opened notablia for a year is signed out.

## Sign out

Select **Sign out** on the Account screen.

- Only this device is signed out. Your other devices stay signed in.
- notablia removes your data from this device, so nothing of yours stays on a shared device. Your account keeps it, and signing in again brings it back.
- If you have reviews that haven't been saved to your account yet, notablia saves them first. It asks only if that fails, for example offline. If you sign out anyway, those reviews are lost (see [Learn offline and on several devices](../learning/offline-and-devices.md#sign-out)).

## Next steps

- [Install the app](./install-the-app.md) so notablia opens like an app on your phone or desktop.
- [Add your first source](./add-your-first-source.md) to get something to learn.

How sign-in works inside is described in [Accounts](../../architecture/accounts.md).
