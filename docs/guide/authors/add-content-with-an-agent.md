---
type: How-to
title: Add content with an agent
description: Create an access token and connect a coding agent, such as Claude Code, to notablia's MCP server, so it writes a course or another source straight into notablia, and review what it writes.
status: draft
tags: [guide, authors, agents, mcp]
---

# Add content with an agent

A coding agent, such as Claude Code, opencode or Codex, can write a course or any other source straight into notablia, without a file in between.
You connect it once, with an access token from the **Account** tab.
Then you ask it for a course in your own words, and the course waits in notablia until you add it.
Everything the agent writes waits for you: a new source until you add it, a change until you accept it.

The agent connects to notablia's MCP server, and gets everything it needs to write good items from it: notablia's writing guidance, the [feed format](./feed-format.md) and what each kind of item looks like.
You don't need to install the `notablia-feed` skill for it.

Claude on the web, the desktop or the phone can't connect yet: it writes a file that you add in the app instead ([Write with your agent](./write-with-your-agent.md)).

## Create an access token

1. On the **Account** tab, find **Access tokens** and select **Create a token**.
2. Give the token a name that tells you where you use it, such as "Claude Code on my laptop".
3. Choose when it expires: in 30 days, 90 days or a year.

   ![Create a token: the Name field with "Claude Code on my laptop", Expires in with 30 days, 90 days, which is selected, and 1 year, and the Create button](./images/create-token.png)

4. Select **Create**.

notablia shows the token once.
Copy it now, or copy the setup for your agent right below it, which has the token filled in.
Once you select **Done** or leave the screen, notablia can't show the token again; if you lose it, create a new one.

![Your new token: the token with "Copy your token now. You won't see it again." and Copy, then Use your token with Claude Code, opencode, Codex and GitHub, the command to run in a terminal with Copy, and Done](./images/new-token.png)

Treat a token like a password: anyone who has it can read and change your sources from files and agents.
It can't reach your other sources, your progress or your settings, and nothing it writes reaches your sessions until you accept it.

You can have up to 10 tokens.
Creating and revoking tokens needs a connection.

## Connect your agent

Copy the setup for your agent from the screen that shows the new token.
Below, `<token>` stands for your token; the setup in the app has it filled in.

**Claude Code:** run this in a terminal.

```sh
claude mcp add --transport http --scope user notablia https://mcp.notablia.dev/mcp --header "Authorization: Bearer <token>"
```

**opencode:** run this in a terminal.

```sh
opencode mcp add notablia --url https://mcp.notablia.dev/mcp --header "Authorization=Bearer <token>"
```

**Codex:** add these lines to `~/.codex/config.toml`.

```toml
[mcp_servers.notablia]
url = "https://mcp.notablia.dev/mcp"
http_headers = { "Authorization" = "Bearer <token>" }
```

The agent lists **notablia** among its MCP servers once it is connected.
Other agents that support remote MCP servers connect the same way: the server's address is `https://mcp.notablia.dev/mcp`, and the token goes into the `Authorization` header as `Bearer <token>`.

## Ask for a course or a change

Ask your agent in your own words, for example:

- "Write a notablia course on Hokusai's life and work."
- "Make a notablia source of the 20 git commands I use most, to memorize."
- "Add a lesson on Hokusai's last years in Obuse to my Hokusai course."
- "The date in the Great Wave item is wrong. Check it and fix it."

The agent writes the way notablia's skill describes it ([Write with your agent](./write-with-your-agent.md#ask-for-a-course)): it checks each fact it can against a reliable page, splits a course into short lessons, names the works it used, and leaves out what it couldn't check.
It can work in several steps, an item or a lesson at a time; you see all of them together in notablia.

The agent can change any of your sources from files and agents, including one you added from a file.
It keeps the ID of every item, so your progress stays.

## Review a new source

A new source from your agent waits for you on two screens:

- **Today** says "Your agent wrote a new source: Hokusai." with **Review** and **Later**:

  ![Today with the Learn card, the course How notablia works, and below them "Your agent wrote a new source: Hokusai." with Review and Later; the Sources tab has a dot](./images/today-new-source.png)

- **Sources** starts with **New from your agent**, which lists each new source:

  ![Sources: New from your agent with Hokusai, 5 items, above the list of your sources with How notablia works and Add a source](./images/sources-new.png)

Select **Review**, or the source on **Sources**, to see its preview: what the source holds by learning policy, who wrote it, the works it is based on, and "Written by your agent on 22 December.":

![New from your agent: Written by your agent on 22 December, Hokusai by Claude, what it is about, 5 items: 2 lessons, 3 to memorize, and Based on two Wikipedia articles, with Discard and Add](./images/preview-agent.png)

- **Add** adds the source as you saw it. It is listed on **Sources**, and its items join your sessions like those of any source.
- **Discard** deletes it, after you confirm. Ask your agent to write it again if you change your mind.

An agent can get facts wrong, so read the preview before you add a course.
If something looks off, ask the agent to check it; the preview shows the newest version the next time you open it.
If the agent changes the source after you opened the preview, **Add** adds what you saw, and the agent's change waits as an update.

**Later** hides the line on Today until your agent writes another new source; the source keeps waiting on **Sources**.
A new source counts towards the 50 sources from files and agents you can keep, until you add or discard it.

## Review changes

When your agent changes a source you added, the change waits for you like any update: Today says "An update for Hokusai", and **Sources** shows a dot.
Select **Review**, then **Show changes**, to see what is new, changed and removed, item by item, before you select **Update** ([Keep your content up to date](../sources/content-updates.md#review-an-update)).
Your progress is kept, as with any update.

If the agent changes the source again before you accept, the update holds all of its changes since you last accepted.
A change that only touches the source's title or description is accepted at once.

The source's screen says "Added by your agent on 22 December." where other sources show their address.
It works like the screen of a source from a file: **Update from a file**, **Export**, **Pause** and **Remove**, and removing it deletes it with your progress ([Add a source from a file](../sources/add-from-a-file.md#remove-it-for-good)):

![The screen of Hokusai: its Lessons, then By Claude, what it is about, Added by your agent on 22 December, its items and the works it is based on, then Update from a file, Export, Pause and Remove](./images/source-agent.png)

## What your agent can and can't do

| Your agent can | Your agent can't |
| --- | --- |
| list and read your sources from files and agents | read your other sources, your progress or your settings |
| create a new source, which waits for you | add a source to your sessions |
| add, change and remove items, and change a source's title, description and credits | accept a change |
| discard a new source you haven't added yet | remove a source you added |

If the agent reports an error, it says what went wrong in its own words, such as a mistake in an item it then fixes, or that you have reached the 50 sources from files and agents.

## See and revoke your tokens

**Access tokens** on the **Account** tab lists your tokens with their names, when you created them, when an agent last used them and when they expire:

![The Account screen scrolled to Access tokens, below the Settings: the token Claude Code on my laptop, created 23 December, last used today, expires 23 March, with Revoke, and Create a token](./images/access-tokens.png)

- To stop an agent from reaching notablia, select **Revoke** next to its token and confirm. The agent can't connect from then on.
- An expired token stays in the list with "Expired on 19 March", so you know which agent stopped working. Create a new token and update the agent's setup, then revoke the old one.

Signing out of notablia doesn't revoke your tokens: they belong to your account, not to the device.

How the MCP server and tokens work inside is described in [MCP server](../../architecture/mcp-server.md).
