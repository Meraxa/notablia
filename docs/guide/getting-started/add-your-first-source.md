---
type: Tutorial
title: Add your first source
description: Subscribe to your first feed, or the sample feed, right after you sign in for the first time.
status: draft
tags: [guide, getting-started]
x-notablia-planned: M3
---

# Add your first source

notablia learns from sources: feeds of learning items that someone publishes, such as your own notes.
Right after you sign in for the first time, you have none yet.
The sample feed is the quickest way to start: it teaches how notablia works, in about a dozen short concepts.

## Add the sample feed

1. Sign in, as described in [Create an account](./create-an-account.md).
   The start screen says that you have nothing to learn yet ([prototype](../../prototypes/M3/start-empty.html)).
2. Select **Add the sample feed**.
   notablia loads the feed and shows what it holds: its title, **How notablia works**, its author and the number of items ([prototype](../../prototypes/M3/preview.html?sample)).
3. Select **Add**.

You are back on the start screen.
It lists the sample feed under **Your sources**, and shows how many new items are waiting for you today ([prototype](../../prototypes/M3/start.html)).

You need a connection to add a source.
Once it is added, its items are on your device, and you can learn them offline.

## Add your own feed instead

If you already publish a feed, select **Add a source by URL** on the empty start screen and enter its address.
[Add a source by URL](../sources/add-a-source.md) explains the steps and what each error means.
To add the sample feed later, add it by its address, `https://docs.notablia.dev/sample/learn.json`.

## Next steps

- [Your first session](./your-first-session.md): learn the first items and see how rating them schedules them.

How adding a source works inside is described in [Sources](../../architecture/sources.md).
