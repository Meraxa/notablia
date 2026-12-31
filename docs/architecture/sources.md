---
type: Explanation
title: Sources
description: How a source is added by URL, how its items are browsed, selected and marked in its panel, and how it is paused, started over and removed.
status: draft
tags: [architecture, sources, lambda, feed]
---

# Sources

A source is a feed a user subscribes to by its URL, or a feed notablia keeps for the user because it has no address, such as one added from a file ([Hosted sources](./hosted-sources.md)).
[Add a source by URL](../guide/sources/add-a-source.md), [Browse the items of a source](../guide/sources/browse-items.md) and [Pause or remove a source](../guide/sources/pause-or-remove.md) describe what users see.
How a source's new versions reach the user is in [Content updates](./content-updates.md).
The feed itself is described in [Feed format](./feed-format.md), the tables in [Data model](./data-model.md).

## How a source is added

```mermaid
sequenceDiagram
    participant App
    participant Fn as Source function (Lambda)
    participant Feed as Feed host
    participant DB as Data API (Postgres)
    App->>Fn: POST /preview { url } with the user's JWT
    Fn->>Fn: check the JWT and the URL
    Fn->>Feed: GET url
    Feed-->>Fn: learn.json
    Fn->>Fn: check the feed (@notablia/feed)
    Fn->>DB: store feed, version and item revisions (service_role)
    Fn-->>App: preview: title, author, item counts, version
    App->>DB: on Add: insert the subscription (as the user)
    App->>DB: download the version's items
```

1. **Add** in the bar or the **Add something to learn** card in **Library** opens the panel **Add something to learn** (HOME-15). The user enters a URL or selects a feed from notablia's catalog ([Common feeds](./common-feeds.md)), and the app asks the source function for a preview.
2. The function checks the user's JWT and the URL, fetches the feed, and checks it with `@notablia/feed`.
3. The function stores the feed, the version and every item revision it doesn't have yet, deletes what the backend no longer keeps ([Data model](./data-model.md), DATA-7), and returns the preview.
4. The user selects **Add**. The app inserts the subscription through the Data API, as the user, pointing at the previewed version: this version becomes the user's accepted copy.
5. The app downloads the version's items to the device (see [Device data](./device-data.md)).
6. Meanwhile, the backend copies the version's media files in the background, and the app downloads them once they are there ([Media](./media.md)).

A preview that is never added leaves a stored version behind.
It stays for a day, so the user can still add it, and is shared by everyone who previews that feed meanwhile; then it is deleted unless someone added it (DATA-7).

## The source function

The source function is a Lambda function (Node.js 24) in the CDK stack, reachable through a Lambda function URL.
It is a thin adapter around `packages/sources`, which holds the fetching and storing logic without AWS code, so the same code runs locally as a small Node server.

- **Who calls it:** the app sends the user's JWT, which it gets from the backend client, as `Authorization: Bearer`. The function checks the signature against the issuing backend's key set at `<backend URL>/auth/jwks` (ES256), and checks `exp`, and that `iss` and `aud` are that backend's URL.
- **Which backend:** the function serves the production backend and the preview branches' backends. Each backend branch has the host `<branch>--notablia.backend.amplify.app` (`prod--notablia` for production), so the stack names them all with one pattern. The `*` in a pattern never matches `--`, so another app's hosts don't match. The issuer must match it, and the function writes to the backend that issued the token.
- **How it writes:** as `service_role`, with requests signed by its IAM role (SigV4, signing name `amplifygen3`), which needs `amplifygen3:Connect`. No key is stored. On the local stack, placeholder credentials do the same.
- **CORS:** the function answers browser requests from `https://notablia.dev`, `https://notablia.amplify.app` and the preview hosts `https://<name>--notablia.amplify.app` itself (the local server: from `http://localhost:5173` and `:4173`), so the local server and the Lambda share one tested CORS check, and the preview hosts can be named by a pattern. The stack configures the origins.
- **Address for the app:** the build variable `VITE_SOURCES_URL`, set per environment by `scripts/setup-amplify.sh`. Locally it points at the Node server on port 3002.
- **Files:** `POST /file` checks and stores a file the user chose, as a new source or a new version of one, and answers with a preview ([Hosted sources](./hosted-sources.md#the-source-function)).
- **Agents:** `/mcp` serves notablia's MCP server, for coding agents with an access token instead of a JWT ([MCP server](./mcp-server.md)). SRC-1 holds for every other path.
- **Updates:** `POST /check` checks the user's sources for new versions and answers 204 ([Content updates](./content-updates.md), UPD-1 to UPD-6, UPD-17), 429 `rate-limited` within a minute of the user's last check (UPD-24), or 401 under SRC-1.
- **Media:** `POST /media` with a list of SHA-256 hashes answers with the files the user has, as many as fit into one answer, and the hashes of those that are missing (MEDIA-9). From M9 on, copying files runs as a separate invocation of the function, started after a version is stored (MEDIA-6).
- **Interface:** `POST /preview` with `{ "url": "…" }` answers 200 with the preview, or with an error code the app turns into the messages below: 401 `unauthorized`, 400 `invalid-url`, 429 `rate-limited`, 422 `not-reachable`, `not-a-feed`, `invalid`, `newer-format` or `too-big`, the first two with a `detail` sentence. Anything else counts as SRC-19.
- **Local server only:** `SOURCES_ALLOW_LOCAL_FEEDS=1` lets the local server fetch `http` addresses on the device itself, on any port, so end-to-end tests can serve their own feeds. The Lambda never reads it, and SRC-2 and SRC-3 hold everywhere else.

## Rules

### Who and what can be fetched

| ID | Rule |
| --- | --- |
| SRC-1 | The source function answers only requests with a valid JWT from one of notablia's backends (signature, expiry, issuer and audience). A token without an expiry or a subject isn't valid. Anything else gets 401. |
| SRC-2 | A feed URL uses `https`, has no user name or password, and is at most 2,000 characters. |
| SRC-3 | The function fetches only from public addresses, on port 443, the standard port for `https`. It refuses a host that resolves to a private, loopback, link-local or otherwise reserved address, and checks every redirect again. It follows at most 3 redirects. |
| SRC-4 | A fetch gives up after 10 seconds in total, redirects and a slow or stalled body included, or when the body passes 5 MB once decompressed (FEED-3). |
| SRC-5 | A user can preview at most 30 feeds per hour. The 31st request gets 429. Previews are counted in the database (`source_previews`), so every instance of the function sees the same count, and a user's parallel previews are counted one after another. |

**Why SRC-3:** the function runs inside AWS, so an unchecked URL could make it read internal addresses, such as the instance metadata service.
Any other port would let anyone use the function to find out which services a public host runs, from AWS's addresses.

### Preview and subscription

| ID | Rule |
| --- | --- |
| SRC-6 | A preview shows the feed's title, its author and its description if it has them, its homepage if it has one, its license and the works it is based on if it names them (FEED-14, FEED-15), and the number of items, split by policy in the order study, memorize, resurface, reference and leaving out policies without items: "23 items: 4 lessons, 13 to memorize, 3 to resurface, 3 for reference." Items that can't be learned yet (FEED-5) are counted separately: "2 of them can't be learned yet." The license reads "License: CC-BY-SA-4.0"; the license links to its SPDX page. Below it, "Based on" lists each work: its title, linked to its `url`, and below the title "by" its author and its license, such as "by OWASP Foundation, CC-BY-SA-4.0". |
| SRC-7 | A URL is compared in normalized form: lowercase scheme and host, no default port, no fragment. A user can subscribe to a normalized URL once. |
| SRC-8 | A preview of a URL the user already has says "You already have this source." and offers **Back** instead of **Add**. |
| SRC-9 | Selecting **Add** subscribes the user to the version the preview showed and closes the panel. The new source has a card in **Library** and **Today** reflects what is ready to learn, also for the first source. |
| SRC-10 | A feed selected in the catalog of common feeds opens its preview at once, without the URL field (CF-5). |
| SRC-11 | Adding a source needs a connection. Without one, the panel **Add something to learn** says "You're offline. Adding a source needs a connection." and disables **Check** and **Choose a file** (HOST-1). |

### Errors

Each error is shown below the URL field, and the field keeps what the user entered.

| ID | When | The app says |
| --- | --- | --- |
| SRC-12 | The URL doesn't start with `https://` or isn't a valid address (SRC-2) | "Enter an address that starts with https://." |
| SRC-13 | The host can't be found, refuses the connection, times out, is not public or uses another port (SRC-3), redirects to an invalid address, or answers with an HTTP error | "notablia couldn't load this address." followed by the reason, such as "The server answered 404 Not Found." The reason is in notablia's words: text from the server, such as its status text, is never shown. |
| SRC-14 | The response isn't JSON, or is JSON without `format` | "This address doesn't serve a notablia feed." |
| SRC-15 | The feed fails the checks (FEED-1 to FEED-3, FEED-6, FEED-7) | "This feed has errors, so notablia can't add it." followed by the first error, such as "items[3].term is missing." |
| SRC-16 | The feed's format is newer than the backend knows (FEED-4) | "This feed uses a newer format than notablia understands yet." |
| SRC-17 | The feed is too big (SRC-4, FEED-3) | "This feed is too big. notablia takes feeds up to 5 MB and 10,000 items." |
| SRC-18 | Too many previews (SRC-5) | "You've checked many feeds in a short time. Please wait a few minutes." |
| SRC-19 | The source function or the backend can't be reached, or fails | "notablia can't be reached right now. Please try again." |

**Why the first error only:** a feed with errors usually has one cause.
The source's own checks (the Astro integration, `vocabulary.mjs`) list every error to the author.

## The source panel

Selecting a card in **Library** opens a panel with the source's title and **Close** (HOME-4).
It shows, from top to bottom:

- its author, its description and its homepage, if it has them, and the feed's address, or for a hosted source where it comes from and when (HOST-6, UP-9)
- its items, counted by policy as in the preview (SRC-6), and how many of its sounds and pictures are on the device, until all are (MEDIA-14)
- its license and the works it is based on, as in the preview (SRC-6)
- its status: "Paused until 19 December", "Paused until you resume" or nothing, and the line of an update or a failed check (UPD-21, UPD-23)
- what can be learned now or when the next review comes (SRC-27)
- the last update, if there was one (UPD-13)
- **Update automatically**, a switch with "New versions are accepted without asking. Progress is always kept." (UPD-17), except for a source from a file or an agent (HOST-10); for one from a repository, with a hint of its own (UP-11)
- for a hosted source, **Export** (HOST-11), next to **Update from a file** for one from a file or an agent (HOST-7)
- **Pause** or **Resume**, **Start over** when there is something to start over (SRC-47), and **Remove**
- **Items**: the source's items in the order of the source, with a filter and, where there are items to memorize, a choice by state and **Select items** (SRC-28 to SRC-46)

A course keeps its **Lessons** card first (CRS-17).

| ID | Rule |
| --- | --- |
| SRC-27 | The panel offers **Learn** if the source has anything ready for a session of its own (SCH-19, SCH-20), even when it has no cards in the mixed plan. This includes a learning or relearning card due within 20 minutes (SCH-11). Otherwise it offers extra new items in place of **Learn** when SCH-21 applies, with "Today's new items are used up. Extra ones add more to your reviews." The panel has one main action: **Start** or **Continue** when the next lesson is open, otherwise **Update** when available, otherwise the learning action. In the panel and on the done screen, **Learn** and the extra offer have an accessible name that includes the visible label and the source's title (HOME-22). With neither, the panel shows no learning button and gives the source's next review if there is one. Its cards wait for the learning plan so they don't move when it arrives. Paused sources get neither learning button (SRC-21). Learning is available offline; a connection is only needed to change the source (SRC-25). |

### The list of items

The list shares its matching, row headlines and opened content with [Search](./search.md), but keeps the source's order and opens an item in the panel.
It works offline (DEV-1). Reading the list and its items records no learning event; opening an item can update the local search history (SRC-38). Only the actions of an opened item (SRC-40) and of a selection (SRC-45) change what is learned.

| ID | Rule |
| --- | --- |
| SRC-28 | **Items** is the last part of the panel, below the settings. It lists the items the app can show from the accepted version (KIND-5), in their stored feed order. **Show more** adds 50 to the first 50 (SEARCH-7) until all matches show. The course's **Lessons** card stays first and is the only part of the panel that lists lessons (CRS-17). Unknown kinds or policies are left out, as in Search (SEARCH-1). |
| SRC-29 | A row shows the item's name, or the beginning of a quote, in the content font as in Search. Below the name, a word shows its translation. Name and translation are cut after two lines each. Instead of the source's title, the row shows at its end **Not started**, **Learning** or **Known** for an item to memorize (STAT-10), **Never asked again** instead of **Known** for a marked one (SCH-26), or **Quote** or **Reference** for an item without a learning state. Rows show no pictures and play no sounds. |
| SRC-30 | The labelled field **Filter** narrows the list as the user types, using Search's matching (SEARCH-2, SEARCH-3) over [the same texts](./search.md#what-is-searched). An empty field matches all items in the chosen state. Changing the text or the state shows the first 50 matches again without changing their order or taking focus from the control just used. |
| SRC-31 | The state choice is **All**, **Not started**, **Learning**, **Known** and **Never asked again**. **All** counts every listable item; **Not started**, **Learning** and **Known** count the source's items to memorize exactly as its **Library** card does (STAT-10, STAT-11), regardless of the text filter. **Never asked again** shows the marked items (SCH-26). They are a part of **Known** and count there too. It stands there while the source has a marked item, and as long as it is chosen. Each choice has its number below its name, so that five fit side by side in the panel. A word counts once. Quotes and reference items only show under **All**. Without items to memorize, there is no state choice. |
| SRC-32 | Directly above the rows, below the state choice, a count gives all matches for the text and state, not just the rows shown. Under **Known**, it also says how many of them are marked, when some are: "306 items, 40 of them never asked again". A polite announcement gives the new count when it changes (SEARCH-7), but not when the list appears, such as after **Back**, so it doesn't talk over what takes the focus. With no matches, the list shows and announces in the count's place what helps: under **All** or without a state choice "Nothing matches your filter. Try fewer words.", with a state and a text "Nothing matches your filter. Try fewer words or choose All.", and with a state and nothing to search for "No items here yet." |
| SRC-33 | A course with only supported lessons has no **Items** part. If there are no rows to browse and the source has items of an unknown kind or policy (KIND-5), **Items** says "This version of notablia can't show this source's items yet.", without a filter or state choice. If there are listable items, the list shows those. |
| SRC-34 | The panel shows its existing content without waiting for any browse work. Once it shows, **Items** takes the accepted items of this source by stored position, and the cards and marks of their skills to classify and count them (STAT-10, SCH-26), from what the panel read to decide what can be learned (SRC-27). It reads nothing more from the device for its rows, no media either. Once the list first shows, its searchable words are prepared in memory (or reused) as in [Search](./search.md#storage). A keystroke uses that data, without reading storage, folding every item's text again or rendering more rows than are shown. Only an opened item needs its rendered card content, status and local media (SEARCH-13, MEDIA-10, MEDIA-16). The list's data stays available for **Back**, without another read. DEV-16 measures the panel, first rows and filtering separately. |
| SRC-35 | The open panel follows the device. Synced progress, marks included (SCH-30), updates row states, their counts, membership in the selected state and the opened item's status; it doesn't rebuild searchable text. The 4:00 learning day (SCH-4) can change the opened item's status but doesn't change row states or their counts. A pause or resume changes learning controls, not browsing. An accepted update replaces the rows together in the new feed order (DEV-6, UPD-16); an item the list can still show stays open by ID and shows its new content, even when it no longer matches. The text, state and page limit stay; if the state choice is no longer available, the list uses **All**. While the list is visible, live changes don't move focus unless the focused control or row disappears, in which case focus goes to **Filter**, or the nearest remaining heading if it is gone. If the opened item's ID is removed or now identifies a lesson or an unsupported item (SRC-28), the panel returns to the list as with **Back** (SRC-36); if the source itself is removed, the panel closes (HOME-6). A newly opened source panel starts with a clear filter, **All** and the first 50. |

**Why the panel and not a page with the item beside the list:** Search has more room that way, because its list spans every source.
Here the list is one step from **Library**, and **Back** returns to the place the user left (SRC-36).

**Why Items is last:** its list grows with every **Show more** and would push the settings away.
When the panel opens on a laptop, at least the heading **Items** and its **Filter** show, so the user sees that there is a list.

**Why marked items stay a part of Known (SRC-31):** then **Not started**, **Learning** and **Known** are the three numbers of the **Library** card and add up to all items to memorize.
A **Known** without them would show another number than the card for the same word.
**Never asked again** answers another question, which of the known ones the user set aside, so it stands last and only where there are some.

**Why keep feed order and separate the counts:** leafing through a source means seeing it as its author wrote it.
The state choices still agree with **Library**, while the count above the rows answers what the current filter leaves.

### An opened item

The panel and Search use one opened-item component (`search-result.tsx`) for card content, status text and **Open in source**.
Any actions specific to a view are supplied by that view, not by the shared content.

| ID | Rule |
| --- | --- |
| SRC-36 | Selecting a row replaces the list with the item and **Back** (HOME-4). Above its name stands "Card", "Quote" or "Reference", without the source's title, which is the panel's name. The item shows its card content, including sound and picture when available on the device (MEDIA-10), the status text of SEARCH-13 and **Open in source** when it has an HTTPS link (FEED-7). A marked item says "Never asked again" here too. Below the status stand the actions of SRC-40. **Back** and browser Back restore the same text, state, page limit and scroll position, and focus the original row, not the last item read. On a live change (SRC-35), keep the original row in view if it is still rendered; otherwise focus **Items**, or the source heading if the part is gone. Looking at an item records no learning event and changes no card, draw or learning count (SEARCH-14); only its actions do (SRC-40). |
| SRC-37 | Below the panel's name stand **Previous**, the item's place (such as "12 of 384") and **Next**. In a narrow window the place has a line of its own above the two buttons (HOME-19). They step through all current matches, including ones beyond the rows shown, without changing how many rows **Back** restores. If the opened item no longer matches, it stays between the matches before and after it in feed order for stepping and for the place shown, but isn't added back to the list. A button is disabled if there is no match in its direction. Stepping doesn't add a history entry: either **Back** goes directly to the list (HOME-5). |
| SRC-38 | Opening from a row updates **Recently opened** immediately. Stepping updates it only after the user stays on the item for one second, without leaving it or the panel. It uses the same device-only history as Search (SEARCH-12). Moving focus in the list, filtering, showing more rows and selecting items (SRC-42) don't update it. |
| SRC-40 | An opened item to memorize has **Never ask again**, or **Learn again** when it is marked, and **Start over** when it has a card or a mark. The first two act at once, for every skill of the item (SCH-30), and each takes back the other. **Start over** asks first (SCH-33). Afterwards the status shows the new state, takes the focus and is announced, as in SCH-31. The item stays open, also when it no longer matches the filter (SRC-37). When the change can't be stored, the item says so (DEV-15). Quotes and reference items have no such action. |

**Why use the same history:** opening an item to look at it is the same act in the list and in Search.
Waiting one second when stepping keeps a quick pass through a source from pushing out the items the user meant to read.

### Keyboard and focus

| ID | Rule |
| --- | --- |
| SRC-39 | In **Items**, Tab and Shift+Tab reach **Filter**, the state choice, **Select items** (SRC-41), each visible row and **Show more**, in order. The state choice uses the arrow keys as a radio group. Rows are buttons; Enter or Space opens one. **Show more** puts focus on the first new row. Opening or stepping shows the item from the top and focuses its name, with the place announced. Left and Right step only from that heading or the step buttons, never from a field, link or scrollable content. Up and Down keep their usual behavior. |

**Why the arrow keys are local:** the state choice, the text field and a wide diagram each need their own keys.
The item heading allows repeated stepping without taking those keys away; the buttons also work without the shortcuts.

### Select several items

Whoever starts a list of 6,000 words knows many of them already, and sees that faster in the list than in sessions.
**Select items** opens the list for that: filter "one", "two", "three" and tick each, or go through 200 words, 50 at a time.

| ID | Rule |
| --- | --- |
| SRC-41 | **Select items** stands beside the count above the rows, when the source has items to memorize. It opens a content of the same name, one of its own in the panel (HOME-5), without the settings above it: the source's title, **Filter**, the state choice, the count and the rows. It lists only the items to memorize, in feed order; **All** counts just those, and quotes and reference items are left out. The filter, the state and the number of rows shown are the list's: both have the same, and **Back** returns to the list with them (SRC-36). |
| SRC-42 | Each row is a checkbox as wide as the row, with the name, the translation and the state of SRC-29. A click anywhere on it or Space selects it or takes it out. A selected row has a tint in addition to its checked box. With Shift, a click or Space does the same to every row from the last one changed to this one; when that one is no longer shown, only to this one. A row is one stop for Tab. Nothing opens from here. |
| SRC-43 | What is selected are items, not rows. An item stays selected when the filter, the state or the number of rows changes, when a sync or an update changes its state or content, and when it no longer matches. Then a line below the count says "20 selected items don't match your filter. They're changed too.", which is announced politely. An item that the source no longer holds as one to memorize drops out. The selection stays as long as the app is open, for each source, also after **Back**, Escape and **Close**: the button then says "Select items (23 selected)". In a narrow window it shows only "Select items", to fit beside the count, and still says the rest to screen readers. An action (SRC-46), **Clear selection**, a reload and signing out end it. |
| SRC-44 | Beside the count, **Select all 312** adds every match of the filter and the state to the selection, also those whose rows aren't shown yet. The button always has their number. It is off when all of them are selected. **Clear selection** next to it, while anything is selected, takes out everything, also what doesn't match the filter. |
| SRC-45 | The top line of the panel, which stays in view while the rows scroll, says "Select items", and with a selection "23 selected", which is announced politely. There it has the actions: **Never ask again**, or **Learn again** when every selected item is marked, with the key of SCH-29, which works from everywhere in **Select items**; and a menu **More actions** with **Start over**, when a selected item has a card or a mark, and **Learn again**, when only some are marked. Without an entry, there is no menu. The menu stands before the main action, which so keeps its place. In a narrow window, both stand on a second line of the same header. Its room and that of **Clear selection** are there from the start, so selecting the first item moves no row. A row that takes the focus stops below the header, however high it is. Each action changes only the items it can change: **Never ask again** those not marked, **Learn again** those marked, **Start over** those with a card or a mark. No other bar covers the rows. |
| SRC-46 | An action changes all its items in one step or none (DEV-21). Meanwhile the top line says "Saving 6,250 items…" and rows and actions do nothing. Then nothing is selected, and the rows, their states and the counts follow. The top line says what happened, which is announced: "You won't be asked 23 items again." or "23 items are learned again.", both with **Undo**, or "23 items are new again." after **Start over**, which asks first (SCH-33). A single item is named, as in SCH-28. **Undo** records the opposite for exactly the items that the action changed, and selects again what was selected. It and the main action take each other's place, so the second click of a double one does nothing. The line stays until an item is selected or **Select items** is left. The focus goes to the row it was on last, or to the one that took its place, or to **Filter**. When the change can't be stored, the selection stays and the top line says so (DEV-15). |

**Why a mode and not a checkbox in front of every row:** reading a source and sorting out its words are two jobs.
With a box and a row to open side by side, a miss of a few pixels opens the word instead, every row has two stops for Tab, and whoever only reads sees boxes they don't need.
In **Select items** the whole row is the target, which counts with hundreds of them.
The price is one click more, and that a word can't be opened there; its translation stands in the row.

**Why the actions stand in the top line:** it is always there, so it hides no more rows than before.
A bar at the lower edge would cover them, also the one that has the focus.

**Why Select all needs no question:** the number stands on the button, in the top line and in the line afterwards, and **Undo** brings back exactly what was before, for one item as for 6,000.
A question at every mark would be answered without being read.

**Why the selection outlives the panel:** a click beside the panel or Escape closes it (HOME-4), and going through 200 words is too much work to lose that way.

## Pause and remove

| ID | Rule |
| --- | --- |
| SRC-20 | **Pause** asks "Pause How notablia works?" with "Its items leave your sessions until the pause ends. Your progress waits." and **For a week**, **For a month**, **Until I resume** and **Cancel**. The pause is stored on the subscription as the moment it ends: seven or 30 days from now, or never. |
| SRC-21 | While a source is paused, its items are left out of sessions, Today's counts, the new items of the day (SCH-6, SCH-7) and the daily draw of quotes (RES-1). Its panel offers neither **Learn** nor extra new items (SRC-27). Its cards keep their due dates. Search still finds its items, and its updates are still checked and shown. A paused course's lessons can't be started (CRS-19). |
| SRC-22 | A pause ends when its moment passes by the device's clock, offline too, or with **Resume**. Its cards that fell due meanwhile are due, and sessions take them in the usual order (SCH-10). |
| SRC-23 | **Remove** asks "Remove How notablia works?" with "Its items leave your sessions and Search. Your progress is kept: if you add this source again, it comes back." and **Remove** and **Cancel**. Removing deletes the subscription, and every device deletes the source's items and media at its next read of the subscriptions (DEV-5). Cards and events stay. The panel closes, and **Library** says "How notablia works was removed." |
| SRC-24 | Adding a removed source again, by the same normalized URL (SRC-7), gives the same feed and the same skill IDs (KIND-7), so its items come back with their progress. A hosted source has no address to come back by, so it is removed for good instead, with its progress (HOST-12, HOST-13). |
| SRC-25 | Pausing, resuming, removing, switching **Update automatically**, updating from a file and exporting (HOST-7, HOST-11) need a connection. Without one, they are disabled, and the source's panel says "You're offline. Changing a source needs a connection." They reach the user's other devices at their next read of the subscriptions (DEV-5); a session that runs keeps its cards (DEV-7). **Start over** changes the progress and not the source, so it works offline (SRC-47). |
| SRC-26 | When every source is paused, **Your cards** says "Nothing to learn right now." and "All your sources are paused." |

**Why pausing keeps due dates:** a pause is a break from a source, not a promise to remember it.
Overdue cards come back with ordinary sessions, and FSRS schedules them from the longer gap.
Shifting every due date by the pause would need a pause event in the replay (SCH-16) for little gain.

**Why removing keeps progress:** removing is easy to regret, and the event log only grows anyway (DEV-3).
Deleting an account deletes the progress (M13).

## Start over with a source

| ID | Rule |
| --- | --- |
| SRC-47 | **Start over** in the source's panel makes everything the user learned in it new again, after the question of SRC-48. It starts over every item to memorize of the accepted version that has a card and isn't marked (SCH-32), and makes every finished lesson unfinished (CRS-20), in one step (DEV-21). It stands there only when there is such an item or lesson, so a source with only quotes or reference items never has it. It works offline and while the source is paused, which it stays. |
| SRC-48 | It asks "Start over with English vocabulary?" and says in numbers what is lost, each sentence only when it applies: "306 items lose their schedule and are new again.", "3 finished lessons are unfinished again, so you start from the first one.", "40 items you marked Never ask again stay as they are." and always "This can't be undone." The buttons are **Start over** and **Cancel**, which has the focus. While it is stored, the panel's button says "Starting over…". Then the panel shows its top with "You start over with English vocabulary.", which is announced, the focus goes to the source's name, and a course that isn't paused offers **Start** (CRS-17, CRS-19). When it can't be stored, the panel says so (DEV-15). Either message goes when another action starts. |
| SRC-49 | A marked item isn't touched: it keeps its mark, and the schedule it goes on with when it is taken back (SCH-30). Feedback on quotes stays too, so they come back as often as before (RES-4); a quote that a lesson practises waits for that lesson again (CRS-4). Only what the device knows when the user confirms is started over. |

**Why marked items stay as they are:** the user knows them, and that doesn't change with a new start.
To be asked them again too, choose **Never asked again** in **Select items**, select all and start over.

**Why only what the device knows:** the question names what is lost, and nothing else may go.
A lesson that another device finished and hasn't synced yet stays finished.

## How the rules are checked

- Unit tests in `packages/sources` check the URL rules and the address and port checks with a stubbed resolver (SRC-2, SRC-3, SRC-7), the limits with a stubbed server, including a body that stops arriving, compressed or not (SRC-4), and every error (SRC-12 to SRC-17).
- Unit tests in `packages/sources` check the JWT rules with keys made in the test (SRC-1) and the preview's answers with a stubbed store, including the rate limit (SRC-5).
- End-to-end tests run the local server against the local stack, fetch a feed the test serves, and check what is stored and the limit.
- End-to-end tests against the local stack, with the source server running locally, add a common feed, add a feed by URL, try a URL that is already added, and try a feed with an error (SRC-6, SRC-8 to SRC-11). The tests serve their feeds themselves.
- Unit tests of the app check that a paused source's items are left out of sessions, counts, new items and the draw of quotes, and come back with their due dates when the pause ends (SRC-21, SRC-22). They check the pause's end moments, the panel's offline state and what **Your cards** says when every source is paused (SRC-20, SRC-25, SRC-26). The app leaves paused items out where it gathers what the scheduler gets, since only it knows each item's source.
- An end-to-end test pauses a source, sees its cards leave Today's counts, resumes it, removes it, adds it again, and finds its progress back (SRC-21 to SRC-24).
- Unit tests and stories show the panel with **Learn** (also without a mixed count), with the extra offer, with only a next review, with nothing to learn or schedule, and while paused or offline (SRC-27).
- Unit tests of the app check the rows of every kind and policy, their order and **Show more** (SRC-28, SRC-29), that the filter matches as Search does on the same items and keeps the order (SRC-30), the choice, its numbers and when it is left out (SRC-31), the count above the rows and the text with nothing left (SRC-32), and when the part is left out or says that it can't show the items (SRC-33).
- Tests with `fake-indexeddb` check that the list follows the panel's existing content, no reads on keystrokes, no learning writes, and what is reused after a card or item change. Tests with a fixed clock check syncing progress and a mark, a pause and resume, crossing 4:00, and accepting an update that reorders, changes or removes items, including the open item (UPD-16, SRC-34, SRC-35).
- Interaction tests check that both Back controls restore the original row, scroll position and page limit after stepping past the rendered rows, including the fallback when the row is gone. They check that stepping skips no match, stops at both ends and adds no history entry. A test with a clock checks immediate and delayed history writes, including leaving before one second (HOME-5, SRC-36 to SRC-38).
- Stories in both themes show the list with every kind, each state, no matches, no state choice and unsupported items, and opened words, quotes and diagrams with and without local media where applicable (QUO-9, VOC-17, VOC-29). At 1,280 × 800, the stories of the panel for a vocabulary and for a source from a repository show **Items** and **Filter** without scrolling (SRC-28). Axe and keyboard tests check tab order, paging and live-update focus, and that the step keys don't intercept typing, radio controls or scrolling a diagram. A screen reader check covers the match count, the empty message and the opened item's name and place (SRC-32, SRC-35, SRC-39).
- Unit tests of the app check the state **Never asked again**: its row, its number, that **Known** still agrees with **Library**, and when the choice is there (SRC-29, SRC-31). They check the actions of an opened item for each state, also a gated, a marked and an unrated one, that a quote has none, and where the focus goes (SRC-40).
- Interaction tests check **Select items**: rows with the mouse, Space and Shift in both directions, also after the filter changed (SRC-42); that the selection survives a new filter, a sync that changes a state, an accepted update that removes an item, **Back** and closing the panel (SRC-43); that **Select all** takes the rows not shown and only the matches (SRC-44); which actions stand there for each mix of items, and the key (SRC-45); and the line, **Undo** with items that were marked before, the second click of a double one, the focus and a write that fails (SRC-46). Stories in both themes show the top line without and with a selection, with a menu, while saving and with **Undo**, at 1,280 and 320 pixels. The story tests check that no focused row is behind the top line, that selecting the first item moves no row in windows of any width, and that the five choices stand side by side with the largest numbers (SRC-31, SRC-45).
- Unit tests check what a source's start over records and leaves alone: marked items, quotes, items not started, lessons (SRC-47, SRC-49), and each sentence of the question with one, several and none (SRC-48). Stories show the question for a vocabulary and for a course.
- An end-to-end test goes offline, filters "one", "two" and "three", selects each and marks them, undoes it and marks them again, starts over with a learned one, and finds the same states on a second browser context after both have synced (SRC-41 to SRC-46). Another one starts over with a course and works through its first lesson again (SRC-47 to SRC-49, CRS-20).
- An end-to-end test opens a source offline, filters it, chooses a state, opens a row with Enter, steps with the arrow keys and returns to the same row with browser Back. It finds opened items under **Recently opened** after a restart (DEV-1, SRC-28 to SRC-39).

## Trade-offs

- **A preview stores before the user decides.** A preview that is never added leaves a version in the database for a day (DATA-7). Until then, one account's previews can hold up to a day of 30 feeds of 5 MB an hour; open registration needs a storage budget per user on top.
- **One function for production and previews.** Previews don't get their own function, so a change to the function reaches production and previews together. The function is small, and its logic is tested in `packages/sources`.
- **Feeds at an address must be public.** Agents without a repository hand the user a file instead ([Hosted sources](./hosted-sources.md)), and private repositories upload theirs ([Uploads](./uploads.md)).

## Not chosen

| Option | Why not |
| --- | --- |
| Fetching in the browser | Works only with hosts that send CORS headers, and M6 needs fetching on the backend for updates anyway. |
| Adding without a preview | A wrong URL would be saved before the user sees what it is. |
| A checkbox in front of every row of the list | Two targets side by side in each row, also for those who only read. See SRC-42. |
| A question before many items are marked | **Undo** brings back exactly what was before (SRC-46). |
| One event that starts over a whole source | A new kind for the backend, every device and the replay of every skill, and it couldn't leave marked items or later answers alone. |
| Deleting progress when a source is removed | Removing is easy to regret, and the log only grows (DEV-3). See SRC-23. |
| Pausing for a number of days the user types | Three choices cover a holiday, a busy month and an open break. |
| Storing every fetched file in S3 | Nothing reads the raw files. The bucket holds only media. |
| A `service_role` key in Secrets Manager | The backend accepts requests signed with the function's IAM role as `service_role`, so no secret needs storing or rotating. |
