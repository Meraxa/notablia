---
type: Explanation
title: Sources
description: How a source is added by URL - the source function that fetches and checks the feed, the preview, the subscription and the errors a user can see - and how a source is paused and removed.
status: draft
tags: [architecture, sources, lambda, feed]
---

# Sources

A source is a feed a user subscribes to by its URL, or a feed notablia keeps for the user because it has no address, such as one added from a file ([Hosted sources](./hosted-sources.md)).
[Add a source by URL](../guide/sources/add-a-source.md) and [Pause or remove a source](../guide/sources/pause-or-remove.md) describe what users see.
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
- **Pause** or **Resume**, and **Remove**

A course keeps its **Lessons** card first (CRS-17).

| ID | Rule |
| --- | --- |
| SRC-27 | The panel offers **Learn** if the source has anything ready for a session of its own (SCH-19, SCH-20), even when it has no cards in the mixed plan. This includes a learning or relearning card due within 20 minutes (SCH-11). Otherwise it offers extra new items in place of **Learn** when SCH-21 applies, with "Today's new items are used up. Extra ones add more to your reviews." The panel has one main action: **Start** or **Continue** when the next lesson is open, otherwise **Update** when available, otherwise the learning action. In the panel and on the done screen, **Learn** and the extra offer have an accessible name that includes the visible label and the source's title (HOME-22). With neither, the panel shows no learning button and gives the source's next review if there is one. Its cards wait for the learning plan so they don't move when it arrives. Paused sources get neither learning button (SRC-21). Learning is available offline; a connection is only needed to change the source (SRC-25). |

## Pause and remove

| ID | Rule |
| --- | --- |
| SRC-20 | **Pause** asks "Pause How notablia works?" with "Its items leave your sessions until the pause ends. Your progress waits." and **For a week**, **For a month**, **Until I resume** and **Cancel**. The pause is stored on the subscription as the moment it ends: seven or 30 days from now, or never. |
| SRC-21 | While a source is paused, its items are left out of sessions, Today's counts, the new items of the day (SCH-6, SCH-7) and the daily draw of quotes (RES-1). Its panel offers neither **Learn** nor extra new items (SRC-27). Its cards keep their due dates. Search still finds its items, and its updates are still checked and shown. A paused course's lessons can't be started (CRS-19). |
| SRC-22 | A pause ends when its moment passes by the device's clock, offline too, or with **Resume**. Its cards that fell due meanwhile are due, and sessions take them in the usual order (SCH-10). |
| SRC-23 | **Remove** asks "Remove How notablia works?" with "Its items leave your sessions and Search. Your progress is kept: if you add this source again, it comes back." and **Remove** and **Cancel**. Removing deletes the subscription, and every device deletes the source's items and media at its next read of the subscriptions (DEV-5). Cards and events stay. The panel closes, and **Library** says "How notablia works was removed." |
| SRC-24 | Adding a removed source again, by the same normalized URL (SRC-7), gives the same feed and the same skill IDs (KIND-7), so its items come back with their progress. A hosted source has no address to come back by, so it is removed for good instead, with its progress (HOST-12, HOST-13). |
| SRC-25 | Pausing, resuming, removing, switching **Update automatically**, updating from a file and exporting (HOST-7, HOST-11) need a connection. Without one, they are disabled, and the source's panel says "You're offline. Changing a source needs a connection." They reach the user's other devices at their next read of the subscriptions (DEV-5); a session that runs keeps its cards (DEV-7). |
| SRC-26 | When every source is paused, **Your cards** says "Nothing to learn right now." and "All your sources are paused." |

**Why pausing keeps due dates:** a pause is a break from a source, not a promise to remember it.
Overdue cards come back with ordinary sessions, and FSRS schedules them from the longer gap.
Shifting every due date by the pause would need a pause event in the replay (SCH-16) for little gain.

**Why removing keeps progress:** removing is easy to regret, and the event log only grows anyway (DEV-3).
Deleting an account deletes the progress (M13).

## How the rules are checked

- Unit tests in `packages/sources` check the URL rules and the address and port checks with a stubbed resolver (SRC-2, SRC-3, SRC-7), the limits with a stubbed server, including a body that stops arriving, compressed or not (SRC-4), and every error (SRC-12 to SRC-17).
- Unit tests in `packages/sources` check the JWT rules with keys made in the test (SRC-1) and the preview's answers with a stubbed store, including the rate limit (SRC-5).
- End-to-end tests run the local server against the local stack, fetch a feed the test serves, and check what is stored and the limit.
- End-to-end tests against the local stack, with the source server running locally, add a common feed, add a feed by URL, try a URL that is already added, and try a feed with an error (SRC-6, SRC-8 to SRC-11). The tests serve their feeds themselves.
- Unit tests of the app check that a paused source's items are left out of sessions, counts, new items and the draw of quotes, and come back with their due dates when the pause ends (SRC-21, SRC-22). They check the pause's end moments, the panel's offline state and what **Your cards** says when every source is paused (SRC-20, SRC-25, SRC-26). The app leaves paused items out where it gathers what the scheduler gets, since only it knows each item's source.
- An end-to-end test pauses a source, sees its cards leave Today's counts, resumes it, removes it, adds it again, and finds its progress back (SRC-21 to SRC-24).
- Unit tests and stories show the panel with **Learn** (also without a mixed count), with the extra offer, with only a next review, with nothing to learn or schedule, and while paused or offline (SRC-27).

## Trade-offs

- **A preview stores before the user decides.** A preview that is never added leaves a version in the database for a day (DATA-7). Until then, one account's previews can hold up to a day of 30 feeds of 5 MB an hour; open registration needs a storage budget per user on top.
- **One function for production and previews.** Previews don't get their own function, so a change to the function reaches production and previews together. The function is small, and its logic is tested in `packages/sources`.
- **Feeds at an address must be public.** Agents without a repository hand the user a file instead ([Hosted sources](./hosted-sources.md)), and private repositories upload theirs ([Uploads](./uploads.md)).

## Not chosen

| Option | Why not |
| --- | --- |
| Fetching in the browser | Works only with hosts that send CORS headers, and M6 needs fetching on the backend for updates anyway. |
| Adding without a preview | A wrong URL would be saved before the user sees what it is. |
| Deleting progress when a source is removed | Removing is easy to regret, and the log only grows (DEV-3). See SRC-23. |
| Pausing for a number of days the user types | Three choices cover a holiday, a busy month and an open break. |
| Storing every fetched file in S3 | Nothing reads the raw files. The bucket holds only media. |
| A `service_role` key in Secrets Manager | The backend accepts requests signed with the function's IAM role as `service_role`, so no secret needs storing or rotating. |
