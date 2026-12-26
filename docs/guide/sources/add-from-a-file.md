---
type: How-to
title: Add a source from a file
description: Add a learn.json file that an agent wrote, for example Claude on your phone, update it with a newer file, export it, and remove it.
status: draft
tags: [guide, sources, agents]
---

# Add a source from a file

An agent can write a course, or any other source, as a `learn.json` file.
Claude does it in a chat, on your phone too, once you have installed notablia's skill ([Write with your agent](../authors/write-with-your-agent.md)).
You add the file in notablia, and notablia keeps the source for you: there is no address to publish, and nothing else to set up.

## Add a file

1. Save the file your agent gave you on your device, for example in your downloads.
2. On the **Sources** tab, select **Add a source**.
   Before your first source, **Today** offers **Add a source** too.
3. Below the feed address, in **From a file**, select **Choose a file**, and pick the file:

   ![The Add a source screen: the Feed address field and Check, then From a file with its hint, Choose a file and the link How to get one from your agent, then Feeds from notablia](./images/add-file.png)

4. notablia checks the file and shows its preview, as for a feed at an address: its title, who wrote it, what it is about, its items by [learning policy](../content/learning-policies.md), its license and the works it is based on.
   The file's name stands where an address would be:

   ![The preview of hokusai.json: Hokusai by Claude, what it is about, 5 items: 2 lessons, 3 to memorize, and Based on two Wikipedia articles, with Back and Add](./images/preview-file.png)

5. If it is what you asked for, select **Add**.
   Otherwise select **Back**, and ask your agent to change the file.

You are back on the screen you started from, and the source appears on **Sources**.
From here on it works like any other source: a course shows its lessons, its items join your sessions, **Search** finds them, and it reaches your other devices.

An agent can get facts wrong, so look at the preview before you add a course.
**Based on** lists the works the agent used, and each item links to the page its facts come from, with **Open in source** in lessons, sessions and **Search**.
If something looks wrong, ask the agent to check it, and update the source with the new file (see [Update it with a newer file](#update-it-with-a-newer-file)).

Adding a file needs a connection.
Without one, **Choose a file** is disabled, and notablia says "You're offline. Adding a source needs a connection."
You can keep up to 50 sources from files and agents together ([Add content with an agent](../authors/add-content-with-an-agent.md)).

## If notablia can't add the file

notablia shows what went wrong below **Choose a file**.

| Message | What it means | What to do |
| --- | --- | --- |
| This file isn't a notablia feed. | The file isn't a feed, for example a text, a document or a web page. | Ask your agent for the `learn.json` file again, with the `notablia-feed` skill. |
| This feed has errors, so notablia can't add it. | The file doesn't follow [the feed format](../authors/feed-format.md). The message names the first error, such as "items[3].term is missing." | Tell your agent the error. It fixes the file. |
| This feed uses a newer format than notablia understands yet. | The file was made for a newer notablia. | Try again after notablia has been updated. |
| This feed is too big. | The file is over 5 MB or has over 10,000 items. | Ask your agent to split it into several files. |
| You've checked many feeds in a short time. | notablia allows 30 checks an hour, files included. | Wait a few minutes. |
| You have 50 sources from files and agents, the most notablia keeps for now. | You reached the limit. | Remove a source from a file or an agent that you are done with. |
| notablia can't be reached right now. | notablia's servers didn't answer. | Try again later. |
| You already have this source. | You added this same file before. | Nothing to do. To change a source, update it with a newer file. |

## Open a source from a file

On the **Sources** tab, select the source.
Its screen is like that of any source ([Pause or remove a source](./pause-or-remove.md)), with a few differences:

- "Added from a file on 18 December." stands where other sources show their address.
- **Update from a file** and **Export** come before **Pause** and **Remove**.
- There is no **Update automatically**: a new version only comes from a file you choose.

![The screen of Hokusai: its Lessons, then By Claude, what it is about, Added from a file on 19 December, its items and the works it is based on, then Update from a file, Export, Pause and Remove](./images/source-file.png)

## Update it with a newer file

To change a course, for example to add lessons or fix an item, ask your agent for a new version, and update the source with it:

1. On the source's screen, select **Export**, and give the file to your agent with what you want changed ([Change a course](../authors/write-with-your-agent.md#change-a-course)).
2. Save the file the agent gives back.
3. On the source's screen, select **Update from a file**, and pick the new file.
4. notablia shows what changed: the new, changed and removed items, as for any update ([Keep your content up to date](./content-updates.md)).
   Look through them, then select **Update**:

   ![Changes in Hokusai: New (1), Mount Fuji, and Changed (1), Ukiyo-e, open with its explanation before and now, then Update](./images/changes-file.png)

Your progress stays, as with every update.
Changed items keep their progress, unless they were mostly rewritten and you start them over.
Removed items keep theirs, in case they come back.

If you leave the changes with **Back**, the update waits like any other, on the source's screen and on **Today**.
A newer file replaces it.
A file that changes nothing you learn, for example only the description, is taken at once, and notablia says "Hokusai is up to date."

Your progress belongs to each item's ID.
notablia's skill keeps the IDs it finds in the file you exported; an item with a new ID counts as a removed item and a new one.

## Export it

**Export** saves the source as a file named after its title, such as `hokusai.json`: the version you accepted, with everything notablia learns from it.
Use it to change the source with your agent, to keep a copy, or to publish it at an address or in a repository later ([The feed format](../authors/feed-format.md)).

## Remove it for good

Removing a source from a file deletes it, unlike removing a source at an address:

1. On the source's screen, select **Remove**.
2. notablia asks "Remove Hokusai for good?" and says "Its items and your progress on them are deleted, on all your devices. Export it first to keep a copy of its items.":

   ![The dialog Remove Hokusai for good? over the source's screen, with its text and the buttons Cancel, Export and Remove](./images/remove-file.png)

3. To keep a copy, select **Export** first. Then select **Remove**.

The source's items leave your sessions, Today and **Search** on all your devices, and your progress on them is deleted.
You are back on **Sources**, which says "Hokusai was removed."

Other sources keep your progress when you remove them, because adding their address again brings it back.
A source from a file has no address, so its progress could never come back.
A file you exported can be added again, as a new source whose progress starts fresh.

## Offline and on several devices

Updating from a file, exporting, pausing and removing need a connection.
Offline, the source's screen says "You're offline. Changing a source needs a connection."
Once a source is added, you learn it offline like any other.

What you add, update or remove reaches your other devices the next time they are online.
A session that is running there keeps its cards.

How sources from files work inside is described in [Hosted sources](../../architecture/hosted-sources.md).
