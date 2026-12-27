---
type: Explanation
title: Hosted sources
description: Sources whose feed notablia keeps itself because they have no address - how one is added from a file or written by an agent, updated, exported and removed for good, the limits that bound them, and the notablia-feed skill that writes them.
status: draft
tags: [architecture, sources, hosted, files, agents, skills]
---

# Hosted sources

A hosted source is a source whose feed notablia keeps itself, because it has no address to fetch it from.
A hosted source comes from a file, from a coding agent or from a private repository.
An agent, such as Claude on the phone, writes a `learn.json` with the public [`notablia-feed` skill](#the-notablia-feed-skill), and the user adds the file in the app.
A coding agent, such as Claude Code, writes straight into notablia through its MCP server, with an access token from the panel **Agents and repositories** ([MCP server](./mcp-server.md)); a new source it creates waits for the user to add it ([New sources from agents](#new-sources-from-agents)).
A private repository uploads its feed by itself, with its sounds; [Uploads](./uploads.md) describes where it differs from the rules on this page.
[Add a source from a file](../guide/sources/add-from-a-file.md) and [Add content with an agent](../guide/authors/add-content-with-an-agent.md) describe what users see, and [Write with your agent](../guide/authors/write-with-your-agent.md) how they get the file.

Apart from where its versions come from, a hosted source is an ordinary source.
Its feed passes the same checks ([Feed format](./feed-format.md)) and is stored in the same tables ([Data model](./data-model.md)); its versions reach the user as updates ([Content updates](./content-updates.md)); and its items are learned, paused, searched and synced like those of any source ([Sources](./sources.md)).
Files and agents write the same sources: an agent can change a source the user added from a file, and the user can update a source from an agent with a file.
Users never see the term: the app speaks of "a source from a file" and of "a new source from your agent".

## How a file is added

```mermaid
sequenceDiagram
    participant App
    participant Fn as Source function (Lambda)
    participant DB as Data API (Postgres)
    App->>App: read the file, compress it with gzip
    App->>Fn: POST /file with the user's JWT
    Fn->>Fn: check the JWT, the limits and the file (@notablia/feed)
    Fn->>DB: store a feed owned by the user, its version and item revisions (service_role)
    Fn-->>App: preview: title, author, item counts, version
    App->>DB: on Add: insert the subscription (as the user)
    App->>DB: download the version's items
```

1. In **Add something to learn**, the user selects **Choose a file** and picks a file (HOST-1). The app reads it and sends it, compressed, to the source function (HOST-2).
2. The function checks the user's JWT (SRC-1), the limits (SRC-5, HOST-4) and the file: it fills in missing revisions (HOST-3) and checks the feed with `@notablia/feed`.
3. It stores a new feed with the user as its owner and no address, with the version and its item revisions, and returns the preview, as for an address (SRC-6).
4. On **Add**, the app inserts the subscription as the user (SRC-9), and the items reach the device like those of any source (DEV-5).

A preview that is never added leaves a feed without a subscription behind, which the cleanup deletes a day later, like the preview of an address (DATA-7).

## The source function

- **Interface:** `POST /file` with the file compressed with gzip as its body, `Content-Type: application/gzip`, and the user's JWT (SRC-1). With `?feed=<feed ID>`, the file is a new version of that source (HOST-7); without it, a new source.
- **Answers:** 200 with the preview of [Sources](./sources.md#the-source-function), without `url`, or an error code: 401 `unauthorized`, 404 `not-found` for a feed the user doesn't own or no longer subscribes to, 409 `too-many-files` (HOST-4), 429 `rate-limited` (SRC-5), 422 `not-a-feed`, `invalid` with a `detail` sentence, `newer-format` or `too-big`. A body that isn't gzip is `not-a-feed`. With `?feed=`, the preview also says with `accepted` whether the new version was accepted at once (HOST-8). The function URL refuses a request over 6 MB with 413 before the function runs; the app counts it as `too-big`. Anything else counts as SRC-19. On `not-found`, the app reads the subscriptions again (DEV-5).
- **Storing:** `hosted_sources(owner)` gives the user's sources from files, for the limit, the feed of `?feed=` and HOST-5, before the preview is counted. `store_feed_version` gets the owner for a new hosted feed, or the feed's ID for a new version of one, and the cleanup runs afterwards, so a version the new one replaced goes at once (HOST-9, [Data model](./data-model.md#functions)).

**Why gzip:** a Lambda function URL accepts at most 6 MB per request, and a feed of 5 MB grows past that once escaped into the request's event.
Compressed, a feed is a fraction of its size; the function counts the 5 MB of FEED-3 while it decompresses, as it does for a fetched feed (SRC-4).
A function URL hands a body of a text type such as `application/json` to the function as text, which would break the compressed bytes; `application/gzip` arrives base64-encoded and intact.

## Rules

### Adding a file

| ID | Rule |
| --- | --- |
| HOST-1 | The panel **Add something to learn** shows a card **From a file** below the feed address, with "A learn.json file that your agent wrote, for example Claude on your phone.", **Choose a file**, and the link "How to get one from your agent" to [Write with your agent](../guide/authors/write-with-your-agent.md) on the docs site. **Choose a file** opens the device's file picker for JSON files. Without a connection, it is disabled under SRC-11. |
| HOST-2 | The app sends the chosen file to `POST /file`, compressed with gzip, and shows the preview it gets back. The preview shows the file's name where the preview of an address shows the address, and is otherwise the same (SRC-6). The app refuses a file over 5 MB before sending it (SRC-17). The function checks the file like a fetched feed (FEED-1 to FEED-18). Its errors show below **Choose a file** in the words of SRC-15 to SRC-19, with "This file isn't a notablia feed." for a file that isn't JSON or has no `format` (SRC-14). Every file counts as a preview (SRC-5). |
| HOST-3 | Before the checks, notablia fills in the revision (FEED-6) of each item it can learn that has none. A revision the file gives is checked as in any feed, so a wrong one refuses the file. An item notablia can't learn yet (FEED-5) keeps the rule of FEED-6: it needs its revision. |
| HOST-4 | A user has at most 50 sources from files and agents together, those waiting to be added included (HOST-17). When they have 50, a new file isn't checked or counted; it gets "You have 50 sources from files and agents, the most notablia keeps for now. Remove one to add another." below **Choose a file**, and an agent's new source gets the error of MCP-15. The database refuses a 51st subscription to feeds the user owns, so the limit holds without the app too. |
| HOST-5 | A file with the same content hash ([Feed format](./feed-format.md#versions-and-the-content-hash)) as the accepted copy of one of the user's hosted sources shows that source's preview with "You already have this source." and **Back**, like SRC-8, and stores no new feed. Any other file becomes a new source, even one that shares item IDs with a source the user has. |

**Why HOST-3:** an agent in Claude's apps writes the file in a chat, where hashing normalized text exactly right is easy to get wrong, and notablia computes every revision anyway to check it (DATA-6).
A revision in the file is still checked, so no stored revision ever differs from its content.
The skill leaves revisions out, and removes them from an exported file before it changes it ([The notablia-feed skill](#the-notablia-feed-skill)).

**Why 50 (HOST-4):** a hosted source is kept for good, unlike a preview (DATA-7), so the limit bounds what one account stores: at most 50 sources of 5 MB, each with at most two versions (HOST-9).
Fifty courses are more than one person works through in a long time, and the limit can rise once usage shows what is needed.

**Why HOST-5:** a file added twice would put every item into sessions twice.
Matching by item IDs instead could update the wrong source, since two courses can share IDs such as `lessons/introduction`. The user chooses which source to update in its panel (HOST-7).

### The source's panel

| ID | Rule |
| --- | --- |
| HOST-6 | Instead of the feed's address, a hosted source's panel shows "Added from a file on 18 December." or "Added by your agent on 19 December.", with the day the file was added or the agent created it. A source from a file or agent has no **Update automatically**. Its last card holds **Update from a file** and **Export**, then **Pause** or **Resume** and **Remove**. A source from a repository has different controls (UP-9, UP-11). Everything else is as in any source's panel ([Sources](./sources.md#the-source-panel)), starting with the **Lessons** card for a course (CRS-17). Without a connection, its buttons are disabled under SRC-25. |

### Updating from a file

| ID | Rule |
| --- | --- |
| HOST-7 | **Update from a file** opens the file picker. The chosen file is sent and checked as in HOST-2 and HOST-3, as a new version of the source, which becomes its feed's newest version. The panel then shows the changes view (UPD-22). **Update** accepts it (UPD-12) and returns to the source's panel with "Hokusai is up to date." (UPD-21). Errors show below the source's buttons, in the words of HOST-2. |
| HOST-8 | A file without new, changed or removed items (UPD-5), such as one that changes only the description, is accepted at once, as a check accepts a silent version (UPD-6), and the source's panel says "Hokusai is up to date." without the changes view. |
| HOST-9 | Leaving the changes view with **Back** keeps the update waiting, like any update: the source's panel, the line in **Today** and the **Update** label on the card in **Library** show it (UPD-18 to UPD-21). A newer file or an agent's newer write replaces it. notablia keeps the accepted copy of a hosted source and at most one waiting update (DATA-7). |
| HOST-10 | Update checks don't fetch hosted feeds (UPD-2): their versions come only from files, from agents' writes (MCP-16) and from uploads (UP-8). Only those from a repository have **Update automatically** (UP-11). |

**Why no automatic updates:** a file arrives only when the user chooses it, and an agent's change is one the user asked for but hasn't seen.
The changes view is where the user sees what the agent changed, including a rewritten item that should start over (UPD-10).
An agent's version arrives like a newer file: it becomes the waiting update, and a newer one, from a file or an agent, replaces it (HOST-9, MCP-16).

### Exporting

| ID | Rule |
| --- | --- |
| HOST-11 | **Export** downloads the accepted copy as a file named after the source's title: lowercase, each run of characters other than `a-z` and `0-9` as one `-`, none at either end, and `.json`, such as `hokusai.json`, or `learn.json` when no letter or digit is left. The app reads the version through the Data API and builds the file with `@notablia/feed`: `format`, the version's `source` fields, and each item in feed order with its ID, kind, policy, the content its revision covers (KIND-3), URL and revision. The file passes the feed's checks (FEED-1 to FEED-18) as it is, and gives the same content hash as the version, unless the version had items notablia can't learn yet, which are never stored (DATA-5). Export needs a connection. |

**Why from the backend:** the file is the version the user accepted, the same on every device, with the revisions notablia checked.
It holds everything notablia learns from, so it can be added again, published at an address, or given to an agent to change (HOST-7).

### Removing

| ID | Rule |
| --- | --- |
| HOST-12 | **Remove**, in any hosted source's panel, asks "Remove Hokusai for good?" with "Its items and your progress on them are deleted, on all your devices. Export it first to keep a copy of its items." and **Cancel**, **Export** and **Remove**. **Export** downloads the file (HOST-11) and keeps the dialog open. |
| HOST-13 | **Remove** calls `remove_hosted_source(feed)`, which deletes, in one transaction, the user's subscription, the feed with its versions, and the user's learning events that name one of its skills (KIND-7). The cleanup then deletes the item revisions and media nobody else uses (DATA-7). The panel closes, and **Library** says "Hokusai was removed." (SRC-23). |
| HOST-14 | Every device, at its next read of the subscriptions (DEV-5), deletes a removed hosted source with its items, media, cards and events, including events it hasn't uploaded yet. A session that runs meanwhile keeps its cards (DEV-7); its ratings of them are deleted at the next read. `save_learning_events` skips events that name a skill of a feed that no longer exists, as it skips an event it already has (SYNC-2), so a device that learned offline can't bring the progress back. |

**Why for good:** other sources keep their progress when removed, because the same address brings them back (SRC-24).
A source from a file has no address: a file added again becomes a new source with new skill IDs, so kept progress could never be used again.
The content is the user's own, too, and shouldn't outlive the source.
Export keeps the items; their progress starts fresh when the file is added again.

### Who can read it

| ID | Rule |
| --- | --- |
| HOST-15 | A hosted feed has an owner, the user it was stored for, and no address. Only its owner can subscribe to it (DATA-3), so only its owner can read it (DATA-2), in the app or through their agents (MCP-13). It reaches the owner's devices like any source (DEV-5). |

## New sources from agents

A new source an agent creates is stored at once, but the user hasn't added it yet: it waits, like a preview the user opens later.

| ID | Rule |
| --- | --- |
| HOST-17 | `create_source` (MCP-15) stores a hosted feed from an agent and, in the same transaction, a waiting subscription: one without an accepted version. A waiting source's items aren't downloaded or included in sessions, the counts in **Your cards**, or search. The source appears only in **New from your agent** in **Library** rather than among the added sources, and it counts towards HOST-4. The agent can change it with `update_source` and discard it with `discard_source` while it waits. |
| HOST-18 | While a source waits, **New from your agent** stands at the top of **Library**, above the user's sources. The card has a row for each waiting source, newest first: its title, its item count ("41 items") and a chevron. The row opens the source's preview. |
| HOST-19 | Below **Your cards** and the next lesson (CRS-14), the line for new sources and the line for updates (UPD-19) stand side by side in **Today**, with new sources first. While a source waits that wasn't put off, the line says "Your agent wrote a new source: Hokusai." or "Your agent wrote 2 new sources." with **Review** and **Later**. **Review** opens the preview of the one source, or scrolls to **New from your agent** in **Library** for several. **Later** hides the line until another source starts waiting, like UPD-20. The card in **Library** stays. The line never shows during a session. |
| HOST-20 | The preview of a waiting source is the preview of a file (HOST-2), with "Written by your agent on 19 December." where a file's name stands, and **Discard** and **Add** instead of **Back** and **Add**. It shows the newest version when it opens. **Add** sets the subscription's accepted version to the version it shows, through the Data API as the user, only while the subscription still waits. The panel closes and **Library** shows the source's card (SRC-9). A version the agent stored meanwhile waits as an update (UPD-7). Without a connection, both buttons are disabled under SRC-11. |
| HOST-21 | **Discard** asks "Discard Hokusai?" with "The source your agent wrote is deleted. Ask your agent to write it again if you change your mind." and **Cancel** and **Discard**. **Discard** calls `remove_hosted_source(feed)` (HOST-13) and closes the panel. **Library** says "Hokusai was discarded." Every device drops the waiting source at its next read of the subscriptions (DEV-5). |

**Why a new source waits:** the user asked an agent for it, but hasn't seen it.
The preview shows what it holds and what it is based on before anything joins the user's sessions, as for a file (SRC-6).
Unlike a preview of a file, nobody is looking at the app when the agent writes, so the source waits where the user looks next: **Today** and **Library**.

**Why the agent can still change it (HOST-17):** an agent often writes a course in several steps, and the user may open the preview between two of them.
The preview shows the newest version when it opens, and **Add** accepts exactly the version the user saw.

## The notablia-feed skill

| ID | Rule |
| --- | --- |
| HOST-16 | The public skill `notablia-feed` is the folder `.agents/skills/notablia-feed/`, in the [Agent Skills](https://agentskills.io/) format: its text, `SKILL.md`, the tool for vocabulary lists, `scripts/vocabulary.mjs`, the one that uploads a feed, `scripts/upload.mjs` (UP-1), and the workflow that runs both, `scripts/upload.yml` (UP-12). The frontmatter of `SKILL.md` holds only `name` and `description`, since Claude's apps refuse a skill with other keys. The docs site publishes it as `https://docs.notablia.dev/skills/notablia-feed.zip` (DOCS-10), and the MCP server hands its text to every agent that connects, from the same file (`get_writing_guide`, MCP-11); the text says where to get the tool. |

The skill turns a topic, the user's notes or a link into a feed, a course or a collection, and tells the agent how to:

- **Understand the request:** what the user should be able to recall or look up afterwards, and whether it is a course; it asks one question when that isn't clear.
- **Plan and write** items and lessons: kinds and policies from the [published schema](./feed-format.md#the-published-schema), one idea per item, lessons of three to six items in order, units for a long course, its own words. This guidance lives only here; the repository's `write-feed` skill reads it and adds what common feeds need ([Common feeds](./common-feeds.md#writing-common-feeds)).
- **Build a vocabulary list** as tables in a repository, with the tool `scripts/vocabulary.mjs` that is part of the skill's zip, instead of writing hundreds of words into a feed by hand ([Vocabulary](./vocabulary.md#the-vocabulary-repository)).
- **Back up every fact:** it checks each fact it can against a reliable page and puts that page in the item's `url`, so **Open in source** leads to it. It names the works the source is based on in `source.credits`, with their licenses. What it can't back up, it leaves out and lists in the chat. The app doesn't require a `url`: common knowledge, such as words and their translations, needs none.
- **Name the writer:** `source.author` is the agent's name, such as "Claude", unless the user names another, so the preview shows who wrote it.
- **Leave out revisions:** notablia fills them in (HOST-3). In an exported file it changes, it removes every `revision` first.
- **Keep IDs:** in a file it is given, it keeps every item's ID, and changes nothing it wasn't asked to change, since progress belongs to the ID ([Content updates](./content-updates.md)).
- **Hand over the file** as `<title>.json`, with a short summary: the lessons in order, the item counts, the works it used, and what it left out.
- **Write through the MCP server** instead, when the agent is connected to it: `create_source` for a new source, `get_source` and `update_source` to change one, keeping every ID as in a file, and the same summary, which says that the user reviews it in the app ([MCP server](./mcp-server.md#the-tools)).

**Why a public skill:** most users who want a course don't have a repository, and Claude's apps load a skill once installed.
The skill and the published schema are all an agent needs; notablia runs no AI model ([Vision](../vision.md#non-goals-for-now)).

**Why the server hands out the skill:** a coding agent connected to the server needs nothing else installed, and the guidance stays in one file, so a file and a write through the server follow the same rules.

**Why sources on every item, not a full read-through:** an agent can get facts wrong, and a user can't check a course they haven't learned yet by reading all of it first.
A link on each item lets them check a fact the moment it matters, in a lesson or a session; the preview shows what the course holds and what it is based on (SRC-6), and every later version shows its changes item by item (UPD-22).

## Storage

- `feeds` gets `owner_id`, the owner of a hosted feed, and its `url` stays empty for one. A feed has an address or an owner, never both ([Data model](./data-model.md)). `origin` says whether a file or an agent created it (HOST-6).
- `store_feed_version` stores a hosted feed for its owner, or a new version of one, and a trigger on `subscriptions` enforces HOST-4. For an agent's new source, it also inserts the waiting subscription (HOST-17).
- A subscription without an accepted version waits to be added (HOST-17).
- `remove_hosted_source(feed)` removes a hosted source for its owner, waiting or added (HOST-13, HOST-21).
- The device's `sources` table keeps no address for a hosted source, which tells it apart, and its origin (HOST-6, HOST-14, [Device data](./device-data.md)). A waiting source is kept apart from the user's sources, without items (HOST-17).
  When such a source is gone from the subscriptions, the device notes its feed ID in `removedSources`, and deletes the cards and events of every noted feed at each read, so ratings a running session gave after the removal go too.

## How the rules are checked

- Unit tests in `packages/feed` check filled-in revisions, a given revision that is wrong, an item that can't be learned yet without one (HOST-3), and that an exported file passes `checkFeed` with the content hash of its version, for each kind (HOST-11).
- Unit tests in `packages/sources` check `POST /file` with a stubbed store: gzip and the 5 MB counted while decompressing, each error, the preview count, the limit of 50 before anything is counted, a file the user already has, a new version of a feed the user doesn't own, and a silent new version accepted at once (HOST-2 to HOST-5, HOST-7, HOST-8).
- End-to-end tests against the local stack's Data API check that only the owner subscribes to a hosted feed, that the 51st subscription is refused, that `remove_hosted_source` deletes exactly the caller's subscription, feed and events of that feed, that `save_learning_events` skips events of a feed that no longer exists, and which versions the cleanup keeps (HOST-4, HOST-9, HOST-13 to HOST-15).
- Unit tests and stories of the app show the **From a file** card with its errors and offline state, the preview of a file, the panel for a source from a file, and the Remove dialog with **Export**. Unit tests with `fake-indexeddb` check that a removed source from a file takes its cards and events with it (HOST-1, HOST-2, HOST-6, HOST-12, HOST-14).
- An end-to-end test adds a course from a file, finishes its first lesson, updates it with a newer file through the changes view, exports it and compares the file with the version, then removes it, and finds it gone with its progress on a second browser context (HOST-2, HOST-7, HOST-11, HOST-13, HOST-14).
- End-to-end tests against the local stack's Data API check that a user can't insert a waiting subscription, adds a waiting source only by accepting a version of its feed, and that a waiting source counts towards the 50 (HOST-4, HOST-17, HOST-20).
- Unit tests and stories of the app show the **New from your agent** card in **Library**, the line in **Today** with one and with several waiting sources, the preview of a waiting source with its Discard dialog, offline, and the panel for a source from an agent (HOST-6, HOST-18 to HOST-21). An end-to-end test of the [MCP server](./mcp-server.md#how-the-rules-are-checked) covers the way from an agent's write to the user's sessions.
- A test in `apps/docs` checks the published zip (DOCS-10).

## Trade-offs

- **An export is not the file the user added.** It holds what notablia learns from: `x-` fields, items notablia can't learn yet (FEED-5) and the file's formatting are not kept.
- **One file, one source.** A file that should have updated a source but was added as a new one becomes a second source; only a file with the same content is caught (HOST-5).
- **Files count as previews.** Adding and updating files share the 30 previews an hour (SRC-5).
- **Removing deletes progress,** unlike removing a source with an address (SRC-23). The dialog says so and offers **Export** (HOST-12).
- **A file brings no new media.** It has no address to resolve a relative `src` against (MEDIA-2), so sounds and pictures come only with an upload (MEDIA-13).
- **Files are chosen by hand.** A file from an agent such as Claude on the phone must be available on the laptop before the user picks it.

## Not chosen

| Option | Why not |
| --- | --- |
| Reading the file in the app and writing it through the Data API | Users don't write the shared tables (DATA-1), and only revisions the backend recomputed are stored (DATA-6). The source function already checks and stores feeds. |
| Uploading the file to S3 first, with a presigned address | A bucket, its permissions and its cleanup, for files that fit into one request once compressed. |
| Keeping progress when a source from a file is removed | It could never be used again: a file added again is a new source. |
| Updating a source from a file automatically | Its versions come only from files the user chooses, and the changes view shows what the agent changed (HOST-10). |
| A preview that shows every lesson and item before **Add** | A course of 40 items makes a long preview, and it can't show whether a fact is right. Links on items and the changes view of later versions serve checking better. |
| Requiring `url` on every item | Common knowledge has no page to link, and an agent would invent one to pass the check. |
| Matching a file to a source by its item IDs, to update it | Two courses can share IDs, and updating the wrong source would be worse than adding a second one. See HOST-5. |
