---
type: How-to
title: Add a source by URL
description: Subscribe to a published feed by its URL.
status: draft
tags: [guide, sources]
---

# Add a source by URL

A source is a feed of learning items, a file usually called `learn.json`, published at a web address.
Your notes can become one, as described in [Publish a feed from an Astro site](../authors/publish-from-astro.md), other people can publish their own, and notablia publishes a few for everyone ([Add a common feed](./add-a-common-feed.md)).
You add a source by its address, and notablia keeps its items on your device.
A file that your agent wrote needs no address: you add the file itself ([Add a source from a file](./add-from-a-file.md)).

## Add a source

1. On the **Sources** tab, select **Add a source**.
   Before your first source, **Today** offers the same as **Add a source by URL**.
2. Enter the feed's address in **Feed address**, for example `https://example.com/learn.json`:

   ![The Add a source screen: the Feed address field with its hint and an address, the Check button, and below them From a file and Feeds from notablia](./images/add-source.png)

   Below it, **From a file** adds a file that your agent wrote ([Add a source from a file](./add-from-a-file.md)), and **Feeds from notablia** lists notablia's own feeds, which you add without typing an address.

3. Select **Check**.
   notablia loads the feed and shows its title, its author, what it is about and how many items it holds, by [learning policy](../content/learning-policies.md), such as "23 items: 4 lessons, 13 to memorize, 3 to resurface, 3 for reference.".
   If the feed states its license or the works it is based on, the preview shows them too, as in [Add a common feed](./add-a-common-feed.md):

   ![The preview of a feed: its address, Notes on security by Sam Example, 3 items: 3 to memorize, a link to its homepage, and the buttons Back and Add](./images/preview.png)

4. If it is the feed you want, select **Add**.
   Otherwise select **Back** and correct the address.

You are back on **Sources**, and the new source appears in the list.
Its reference items never come up in sessions; you find them with **Search** (see [Reference items](../content/reference-items.md)).
Its items to memorize join your sessions in the order the author wrote them, at most 10 new items a day over all your sources, or as many as **New items per day** says in [Settings](../account/settings.md).
If you have several sources with new items, they take turns.

Adding a source needs a connection.
Without one, notablia says "You're offline. Adding a source needs a connection."
Once the source is added, you can learn it offline.

## If notablia can't add the feed

notablia shows what went wrong below the address and keeps what you entered.

| Message | What it means | What to do |
| --- | --- | --- |
| Enter an address that starts with https://. | The address isn't a web address, or uses `http`. | Check the address. notablia only loads feeds over `https`. |
| notablia couldn't load this address. | The server can't be found, didn't answer in time or answered with an error such as 404, or the address uses a port other than the standard one for `https`. The message gives the reason. | Check the address, or try again later. |
| This address doesn't serve a notablia feed. | The address answers, but not with a feed, for example with a web page. | Ask the author for the address of the feed itself, usually ending in `learn.json`. |
| This feed has errors, so notablia can't add it. | The feed doesn't follow [the feed format](../authors/feed-format.md). The message names the first error. | If it is your feed, fix the error and publish again. Otherwise tell its author. |
| This feed uses a newer format than notablia understands yet. | The feed was made for a newer notablia. | Try again after notablia has been updated. |
| This feed is too big. | The feed is over 5 MB or has over 10,000 items. | Split it into several sources. |
| You've checked many feeds in a short time. | notablia allows 30 checks an hour. | Wait a few minutes. |
| notablia can't be reached right now. | notablia's servers didn't answer. | Try again later. |
| You already have this source. | You added this address before. | Nothing to do: its items are already in your sessions. To learn it again after a pause, resume it ([Pause or remove a source](./pause-or-remove.md)). |

Some feeds hold items that notablia can't learn yet, such as kinds of content that come with later versions.
The preview then says how many: "2 of them can't be learned yet."
You can still add the feed, and its other items work as usual.

## Next steps

- [Your first session](../getting-started/your-first-session.md) shows how learning works.
- [Keep your content up to date](./content-updates.md) explains what happens when a source changes.
- [Pause or remove a source](./pause-or-remove.md) explains how to take a break from a source, and what happens to your progress.
  A source you removed and add again comes back with its progress.

How adding a source works inside is described in [Sources](../../architecture/sources.md).
