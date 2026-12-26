---
type: How-to
title: Write with your agent
description: Install notablia's skill in Claude or a coding agent, ask it for a course or another source, add the file it writes, and change the source later.
status: draft
tags: [guide, authors, agents, skills, courses]
---

# Write with your agent

Your agent can turn any topic into a notablia course, or your notes into a source to learn: Claude in its apps, on your phone too, or a coding agent such as Claude Code, opencode or Codex.
notablia's skill, `notablia-feed`, tells it how to plan a course, write its lessons and items, cite its sources, and hand you a file that notablia accepts.
notablia itself runs no AI: your agent does the writing, and you add what it wrote in the app.

## Install the skill

Download [notablia-feed.zip](https://docs.notablia.dev/skills/notablia-feed.zip), then install it in your agent:

| Agent | How |
| --- | --- |
| Claude, on the web, the desktop or the phone | Skills need code execution, which you switch on in Claude's settings under **Capabilities**. In Claude on the web or the desktop app, open **Customize**, then **Skills**, select **Add**, and upload `notablia-feed.zip`. The skill then works in Claude's phone app too. |
| Claude Code | Unzip the file into `~/.claude/skills/`, so the skill is at `~/.claude/skills/notablia-feed/SKILL.md`. |
| opencode, Codex | Unzip the file into `~/.agents/skills/`, so the skill is at `~/.agents/skills/notablia-feed/SKILL.md`. |

You install the skill once.
When notablia improves it, download it again and replace the old one.

## Ask for a course

Ask your agent in your own words, for example:

- "Write a notablia course on Hokusai's life and work."
- "Make a notablia source of the 20 git commands I use most, to memorize."
- "Turn these notes into a notablia course: …"

The agent then:

- asks what you want to be able to recall afterwards, when your request leaves it open
- researches the topic, and checks each fact it can against a reliable page, which becomes the item's **Open in source** link
- splits a course into short lessons of three to six items, grouped into units when it is long ([Write a course](./write-a-course.md))
- names the works it based the source on, with their licenses, which notablia shows under **Based on**
- leaves out what it couldn't check, and tells you so in the chat
- gives you the file, named after the source, such as `hokusai.json`, with a short summary of what it holds

A source without lessons, such as commands to memorize or a cheat sheet to look up, works the same way: ask for "a notablia source" instead of a course.

## Add the file

Save the file on your device, then add it in notablia: on **Sources**, select **Add a source**, then **Choose a file** below the feed address ([Add a source from a file](../sources/add-from-a-file.md)).

Read the preview before you select **Add**.
It shows what the source holds, by learning policy, and the works it is based on.
An agent can get facts wrong: if something looks off, ask the agent about it before you add the file.

## Change a course

Your agent doesn't remember the course, but notablia does.
To change it, start from notablia's copy:

1. On the course's screen in notablia, select **Export**.
2. Give the file to your agent with what to change, for example "Add a lesson on Hokusai's last years in Obuse to this course."
3. Save the file the agent gives back, and select **Update from a file** on the course's screen.
4. notablia shows what changed, item by item, before you accept it.

The skill keeps the ID of every item it finds in the file, so your progress stays.
Always start from a file you just exported, not from an old copy: it holds the version you accepted.

## Check what the agent wrote

notablia shows where each item comes from, so you can check a fact when it matters:

- **Open in source** leads to the page the agent checked an item against.
- **Based on**, in the preview and on the source's screen, lists the works the source is based on, with their authors and licenses.
- The preview says who wrote the source, such as "by Claude".

If an item is wrong, ask your agent to fix it, and update the source with the new file.

## Without a file

A coding agent, such as Claude Code, opencode or Codex, can write straight into notablia through its MCP server instead, without a file in between and without installing the skill ([Add content with an agent](./add-content-with-an-agent.md)).
It can also change the sources you added from files.

How sources from files and the skill work inside is described in [Hosted sources](../../architecture/hosted-sources.md#the-notablia-feed-skill).
