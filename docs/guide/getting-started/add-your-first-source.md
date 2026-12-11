---
type: Tutorial
title: Add your first source
description: Subscribe to your first feed, or the sample feed, right after you sign in for the first time.
status: draft
tags: [guide, getting-started]
---

# Add your first source

notablia learns from sources: feeds of learning items that someone publishes, such as your own notes.
Right after you sign in for the first time, you have none yet.
The sample feed is the quickest way to start: it teaches how notablia works, in about a dozen short concepts.

## Add the sample feed

1. Sign in, as described in [Create an account](./create-an-account.md).
   **Today** says that you have nothing to learn yet:

   ![The empty Today screen: Nothing to learn yet, with the buttons Add the sample feed and Add a source by URL, and the tab bar with Today, Search, Sources and Account](./images/today-empty.png)

2. Select **Add the sample feed**.
   notablia loads the feed and shows what it holds: its title, **How notablia works**, its author and the number of items by policy:

   ![The preview of the sample feed: its address, How notablia works by notablia, 19 items: 13 to memorize, 3 to resurface, 3 for reference, a link to docs.notablia.dev, and the buttons Back and Add](./images/preview-sample.png)

3. Select **Add**.

You are back on **Today**.
It shows how many new items are waiting for you today, and the **Sources** tab lists the sample feed:

![Today: 0 to review, 10 new, 3 quotes, and the Learn button](./images/today.png)

![The Sources tab: How notablia works with 19 items, and the Add a source button](./images/sources.png)

You need a connection to add a source.
Once it is added, its items are on your device, and you can learn them offline.

## Add your own feed instead

If you already publish a feed, select **Add a source by URL** on the empty Today screen and enter its address.
[Add a source by URL](../sources/add-a-source.md) explains the steps and what each error means.
To add the sample feed later, add it by its address, `https://docs.notablia.dev/sample/learn.json`.

## Next steps

- [Your first session](./your-first-session.md): learn the first items and see how rating them schedules them.

How adding a source works inside is described in [Sources](../../architecture/sources.md).
