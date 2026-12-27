---
type: Explanation
title: MCP server
description: How coding agents write sources into notablia - access tokens in Agents and repositories, the MCP server at mcp.notablia.dev and its tools, how each write becomes a version the user reviews, and the limits that bound it.
status: draft
tags: [architecture, mcp, agents, tokens, hosted, lambda]
---

# MCP server

Coding agents, such as Claude Code, opencode and Codex, write sources straight into notablia through its MCP server, with an access token the user creates in the panel **Agents and repositories**.
What they write is a hosted source, like a source from a file ([Hosted sources](./hosted-sources.md)): an agent creates one, or changes one the user has from a file or from an agent.
Nothing an agent writes reaches the user's sessions on its own. A new source waits for the user to add it, and every change waits in the changes view, like a newer file.
[Add content with an agent](../guide/authors/add-content-with-an-agent.md) describes what users see.

Only coding agents connect in M7d. Claude's apps keep handing the user a file ([Vision](../vision.md#open-questions), question 5).

## How an agent writes

```mermaid
sequenceDiagram
    participant Agent as Coding agent
    participant CF as mcp.notablia.dev (CloudFront)
    participant Fn as Source function (Lambda)
    participant DB as Data API (Postgres)
    participant App
    Agent->>CF: POST /mcp, tools/call update_source, Authorization: Bearer notablia_…
    CF->>Fn: POST /mcp (function URL)
    Fn->>DB: access_token_owner(hash) (service_role)
    Fn->>DB: read the source's newest version
    Fn->>Fn: apply the change, fill in revisions, check the feed (@notablia/feed)
    Fn->>DB: store_feed_version: the new newest version
    Fn-->>Agent: the result: item counts, and that the change waits for the user
    App->>DB: next read of the subscriptions (DEV-5)
    App->>App: Today line, Library label, changes view
```

1. The agent sends a tool call with the user's token. The function finds the token's user (MCP-10).
2. It reads the newest version of the user's hosted source, applies the change, fills in missing revisions (HOST-3) and checks the result like a file (HOST-2).
3. It stores the result as the feed's newest version (MCP-16). For a source the user added, that is a waiting update; for a new source, the version its preview shows (HOST-17).
4. The user's devices see it at their next read of the subscriptions, and the user reviews it in the app ([Content updates](./content-updates.md)).

## Access tokens

### Rules

| ID | Rule |
| --- | --- |
| MCP-1 | The account menu opens the panel **Agents and repositories** (HOME-3). Its **Access tokens** card says "Let a coding agent, such as Claude Code, or a private repository write sources into notablia." and links "How to connect an agent" to [Add content with an agent](../guide/authors/add-content-with-an-agent.md) on the docs site. It lists the user's tokens, newest first, each with its name, "Created 19 December · Last used today · Expires 19 March" and **Revoke**, then **Create a token**. Without tokens, it says "You have no tokens." A token not used yet says "Never used"; one used before today gives the day, such as "Last used 12 December". A date a year or more away from today, before or after, adds the year, such as "Expires 19 December 2027". |
| MCP-2 | **Create a token** opens **Create a token** in the panel, with **Back**: a field **Name** with "So you know where you use it, such as Claude Code on my laptop.", a choice **Expires in** of **30 days**, **90 days** and **1 year** with 90 days selected, and **Create**. A name has 1 to 60 characters after trimming; an empty one gets "Enter a name." below the field. Names don't need to differ. |
| MCP-3 | **Create** calls `create_access_token(name, days)` and shows **Your new token** in the panel: "Copy your token now. You won't see it again.", the token in a read-only field with **Copy**, then **Use your token** with a choice of **Claude Code**, **opencode**, **Codex** and **GitHub**, each showing its setup with the server's address and the token filled in (MCP-6) and **Copy**, then the link "How to connect an agent", or for **GitHub** "How a repository uploads" to [Upload a source from a private repository](../guide/authors/upload-from-a-repository.md), and **Done**, which returns to **Agents and repositories**. **Copy** says "Copied" for two seconds. Leaving **Your new token** in any way forgets the token: notablia keeps only its hash. |
| MCP-4 | A user has at most 10 tokens that haven't expired. With 10, **Create a token** is disabled, with "You have 10 tokens, the most notablia allows. Revoke one to create another." `create_access_token` refuses an 11th too. |
| MCP-5 | An expired token stays in the list with "Expired on 19 March" instead of its expiry, until the user revokes it, so the user sees which agent stopped working. It doesn't count towards MCP-4. |
| MCP-6 | The setups, with `<address>` the server's address of the app's backend (MCP-9) and `<token>` the new token: **Claude Code**: `claude mcp add --transport http --scope user notablia <address> --header "Authorization: Bearer <token>"`. **opencode**: `opencode mcp add notablia --url <address> --header "Authorization=Bearer <token>"`. **Codex**: the lines `[mcp_servers.notablia]`, `url = "<address>"` and `http_headers = { "Authorization" = "Bearer <token>" }`, with "Add these lines to ~/.codex/config.toml." above them. **GitHub**, for a repository that uploads: `gh secret set NOTABLIA_TOKEN --body "<token>"`, with "Run this in the repository that uploads to notablia. Or save the token on GitHub, as the repository's secret NOTABLIA_TOKEN." above it, so the user can set the secret without a terminal (UP-12). |
| MCP-7 | **Revoke** asks "Revoke Claude Code on my laptop?" with "Agents and repositories that use it can no longer reach notablia." and **Cancel** and **Revoke**. **Revoke** deletes the token; the next request with it gets 401 (MCP-10). The card then says "Claude Code on my laptop was revoked." |
| MCP-8 | The card reads the tokens through the Data API each time **Agents and repositories** opens, and keeps nothing on the device. Without a connection, it says "You're offline. Access tokens need a connection." instead of the list and the button. Signing out doesn't revoke tokens; they belong to the account, and deleting the account deletes them (M13). |

**Why tokens expire (MCP-2):** a token sits in an agent's configuration file, often for good.
An expiry the user chooses, without "never", means a forgotten token on an old laptop runs out on its own.
A year is the longest, so a user who doesn't want to renew often still renews once a year.

**Why the setups carry the token (MCP-6):** the user copies one command and is done, instead of putting a token and an address together by hand.
The token sits in the agent's configuration either way.
Codex's `codex mcp add` takes a token only from an environment variable, so its setup is the configuration lines with the token in `http_headers`.

**Why nothing on the device (MCP-8):** the list changes only by the user's hand and is read rarely; a copy on the device would only go stale.

### How a token is made and checked

- A token is `notablia_` followed by 64 hexadecimal digits from two `gen_random_uuid()` values, 244 random bits. The prefix lets secret scanners and the user recognize it.
- `create_access_token(name, days)` checks the name, `days` (30, 90 or 365) and MCP-4, stores the token's SHA-256 with the expiry, and returns the token. It is the only time the token leaves the database. Users execute it; it acts only for the caller (`auth.uid()`).
- The function hashes the token of each request and calls `access_token_owner(hash)` (`service_role`), which returns the owner of a token that hasn't expired, and updates `last_used_at` when it is more than an hour old.
- Revoking deletes the row, so a revoked token fails at the next request; nothing caches a token.
- Neither the function nor its logs ever hold a token in plain text beyond the request that carries it.

## The server

The MCP server is a path of the source function ([Sources](./sources.md#the-source-function)), which already checks and stores hosted feeds as `service_role`.
The logic lives in `packages/sources`, with the official TypeScript MCP SDK, so the local Node server serves it too.

| ID | Rule |
| --- | --- |
| MCP-9 | The server speaks MCP over Streamable HTTP, stateless: every request is a `POST` with a JSON-RPC message and gets a JSON answer, without sessions or server-sent events; `GET` and `DELETE` get 405. Its address is `https://mcp.notablia.dev/mcp` for the production backend, `<function URL>/mcp/<branch>` for the backend branch `<branch>--notablia` of a preview, and `http://localhost:3002/mcp` for the local stack. The app shows its own backend's address: `VITE_MCP_URL`, with `{branch}` filled in from the backend's host on a preview. |
| MCP-10 | Every request needs `Authorization: Bearer <token>` with a token of that backend that hasn't expired. Anything else gets 401 with `WWW-Authenticate: Bearer` and the JSON-RPC error "Your notablia access token is missing, expired or revoked. Create a new one in Agents and repositories." The server acts as the token's owner, and reads and writes only that user's sources. |
| MCP-11 | When an agent connects, the server's `instructions` say, in their first 512 characters: "notablia is a learning app. This server reads and writes the user's notablia sources: courses and collections of items to learn. Call get_writing_guide before you write anything. Nothing you write reaches the user's learning directly: they review every new source and every change in the app first." |
| MCP-12 | The server offers exactly the tools of [The tools](#the-tools). Tools that only read are marked `readOnlyHint`, `discard_source` is marked `destructiveHint`. |
| MCP-13 | A tool reaches only the user's hosted sources: those from files and from agents, added or waiting (HOST-15, HOST-17). Sources with an address, the user's progress and their settings are out of its reach. A source ID that isn't one of them gets the error "No source of the user has this ID. list_sources lists them." |

### The tools

| Tool | Does |
| --- | --- |
| `get_writing_guide` | Returns the `notablia-feed` skill ([Hosted sources](./hosted-sources.md#the-notablia-feed-skill)) without its frontmatter, the published schema `feed-1.json` and every kind's description ([Feed format](./feed-format.md#the-published-schema)). |
| `list_sources` | Lists the user's hosted sources, each with its ID, title, author, where it came from (`file` or `agent`), whether the user added it or it waits (HOST-17), its item counts as in a preview (SRC-6), and whether changes wait for the user's review. |
| `get_source` | Returns one source's newest version as a feed in the [feed format](./feed-format.md), without `revision` fields, with the same facts as `list_sources`. The newest version includes changes the user hasn't reviewed yet, so the agent builds on its own earlier changes. |
| `create_source` | Takes a whole feed: `format`, `source` and `items`. Stores it as a new source from an agent that waits for the user (HOST-17), and returns its ID, its item counts and "Hokusai waits for the user on Sources and Today, where they add it." |
| `update_source` | Takes a source ID and any of: `info`, fields of `source` to set, with `null` removing an optional one; `put`, items that replace the item with the same ID where it stands, or are added at the end; `remove`, item IDs to remove; `order`, every item ID of the result once, in the new order. Applies them to the newest version, in that order, and stores the result (MCP-16). Returns the item counts and what the user sees: "The changes wait for the user's review." for an added source, "Hokusai waits for the user on Sources and Today." for a waiting one. |
| `discard_source` | Deletes a source the agent's user hasn't added yet (HOST-17), with all its versions. An added source gets the error "The user added this source, so only they can remove it, in the app." |

**Why whole items, not field edits:** an agent rewrites an item as a whole anyway, and a whole item is checked by its kind like in a file.
`put` and `remove` keep a small change small, so fixing one item doesn't make the agent write out the whole course again.

**Why the newest version, not the accepted one:** an agent that works in several steps must see what it wrote a moment ago, or each step would undo the one before.
The user still accepts all the steps at once, in one changes view.

### Writing

| ID | Rule |
| --- | --- |
| MCP-14 | `create_source` and `update_source` check their result like a file: missing revisions are filled in (HOST-3), and it must pass FEED-1 to FEED-18, with at most 5 MB and 10,000 items (FEED-3). A result that fails stores nothing and gets the error "This feed has errors, so notablia can't store it." followed by the first error, such as "items[3].term is missing.", or the words of SRC-16 and SRC-17. `order` must name every item of the result exactly once, or gets "order must name every item once." |
| MCP-15 | `create_source` refuses a 51st source from files and agents with "The user has 50 sources from files and agents, the most notablia keeps for now. They can remove one in the app." (HOST-4), and a feed with the content hash of one of the user's hosted sources with "The user already has this source." followed by its ID (HOST-5). |
| MCP-16 | Each successful `create_source` and `update_source` stores one version, which becomes the feed's newest. A version that a newer one replaces before the user accepted it is deleted at once (HOST-9), so a source keeps at most its accepted version and one waiting version. An `update_source` whose result has the content hash of the newest version stores nothing and says "Nothing changed." A version without new, changed or removed items, such as one that changes only the description, is accepted at once for an added source, like a file (HOST-8). |
| MCP-17 | A write builds on the version that was newest when it started. If another write, from an agent or a file, stored a newer version meanwhile, the function reads that one and applies the change again, up to three times, then answers "The source changed while you wrote. Read it again with get_source." Two writes therefore never lose each other's changes. |
| MCP-18 | A user's agents make at most 300 writes an hour: `create_source`, `update_source` and `discard_source`, over all of the user's tokens. The 301st gets "Too many changes in a short time. Wait a few minutes." without doing anything. Writes are counted in the database (`agent_writes`), like previews (SRC-5). Reads aren't counted. Writes don't count as previews. |
| MCP-19 | Every new version of a source arrives on the user's devices at their next read of the subscriptions (DEV-5), as a new source (HOST-17) or as an update (UPD-7), with no update check needed. Agents never accept an update and never switch on **Update automatically**: hosted sources have none (HOST-10). |

**Why 300 writes an hour (MCP-18):** an agent writes a course in many small steps, an item or a lesson at a time, so the 30 previews of SRC-5 would stop it halfway.
What a write stores is bounded anyway: a source keeps two versions (MCP-16), and a user at most 50 hosted sources (HOST-4).
The limit bounds the work instead: each write reads, checks and stores a whole feed.

**Why stored at once, not as a draft:** each step is visible to the agent at once (`get_source`), and nothing depends on the agent remembering to publish.
The user sees the sum of the steps since they last accepted, as one update.

## Infrastructure

- **Address:** `mcp.notablia.dev` is a CloudFront distribution in front of the source function's URL, in the CDK stack `NotabliaMcp` in us-east-1, where CloudFront takes its certificates. It forwards only `/mcp` and, for [Uploads](./uploads.md), `/upload` and the paths below it, with every header but `Host`, caches nothing, and allows only HTTPS ([Infrastructure](./infrastructure.md)). Every other path gets 404 from CloudFront itself, so the function's other paths have no second address.
- **DNS:** the owner adds a `CNAME` record `mcp.notablia.dev` to the distribution, and the certificate's validation record, at the DNS provider of `notablia.dev` ([Environments](../development/environments.md#the-mcp-servers-address)).
- **The app's setting:** the build variable `VITE_MCP_URL`, set per environment by `scripts/setup-amplify.sh mcp` once the address works (MCP-9).
- **The 401's header:** Lambda function URLs rename `WWW-Authenticate` to `x-amzn-Remapped-WWW-Authenticate`, so behind AWS an agent sees only the status and the message of MCP-10. Both say what is wrong, and an agent with a fixed token has nothing to negotiate. OAuth would need the header back ([Vision](../vision.md#open-questions), question 5).
- **Cost:** CloudFront's free tier covers 1 TB and 10 million requests a month, and the certificate is free, so the address costs nothing at notablia's size; the function already exists.
- **Previews and local:** they use the function's URL and the local server directly (MCP-9). Only production gets the stable address, because only production's tokens sit in agents' configurations for long.

**Why one stable address:** every user pastes it into their agents' configurations.
A function URL changes when the function is created again, and every agent would then stop working.

## Storage

- `access_tokens` holds each token's owner, name, SHA-256, creation, expiry and last use ([Data model](./data-model.md)). Users read their own tokens' names and dates but never the hash, create tokens only with `create_access_token`, and delete only their own (DATA-10).
- `agent_writes` counts the writes for MCP-18; rows older than an hour are deleted with the user's next write.
- `access_token_owner(hash)`, `record_agent_write(owner, limit)` and `discard_waiting_source(owner, feed)` are executed only by `service_role`.

## How the rules are checked

- Unit tests in `packages/sources` check the server with a stubbed store, through the MCP SDK's client: the token header and 401 (MCP-10), the instructions (MCP-11), the tool list and hints (MCP-12), each tool on hosted sources only (MCP-13), `update_source` with `info`, `put`, `remove` and `order`, each error, nothing changed and a silent version (MCP-14 to MCP-16), a write that finds a newer version and applies its change again (MCP-17), and the write limit (MCP-18).
- End-to-end tests against the local stack's Data API check that a user creates a token only through `create_access_token`, at most 10, reads names and dates but not the hash, deletes only their own tokens, and can execute none of the `service_role` functions; and that `access_token_owner` refuses an expired or deleted token (MCP-4, MCP-7, DATA-10).
- An end-to-end test creates a token in the app, connects the MCP SDK's client to the local server with the setup's address and token, creates a course, sees it wait in **Today** and **Library**, adds it, changes it with `update_source`, accepts the change in the changes view, and revokes the token, after which the client gets 401 (MCP-1 to MCP-3, MCP-7, MCP-10, MCP-19, HOST-17 to HOST-20).
- Unit tests and stories of the app show the **Access tokens** card with tokens, without, at the limit, with an expired token and offline, the **Create a token** and **Your new token** views, and the Revoke dialog (MCP-1 to MCP-8).

## Trade-offs

- **A token is a key to the user's hosted sources.** Whoever holds it reads them and writes changes that wait for review. It can't reach sources with an address, progress or settings. A change through the MCP server never reaches sessions without the user (MCP-13, MCP-19); an upload does while **Update automatically** is on ([Uploads](./uploads.md#trade-offs)).
- **One token, one level of access.** There are no read-only tokens or tokens for one source: the user decides what to accept in the app anyway.
- **The token sits in the agent's configuration.** Claude Code and opencode write it to their own configuration files, Codex to `config.toml`. Revoking and expiry limit the damage of a leaked file.
- **Big sources are big answers.** `get_source` answers with a whole feed, which can fill a small agent's context; there is no tool that reads single items yet. A feed whose answer passes the function URL's 6 MB gets "This source is too big to read here. The user can export it in the app." instead.
- **No new media.** An agent can keep a source's sounds and pictures, but not send new ones (MEDIA-13). For a course with pictures, it writes a folder and uploads it for the user's review (UP-13, [Media](./media.md#who-prepares-media)).

## Not chosen

| Option | Why not |
| --- | --- |
| A tool that takes a picture | The file would pass through the agent's context as Base64 text: a small picture of 50 KB is about 67,000 characters. The upload tool sends it directly. |
| OAuth sign-in instead of tokens | Whether Amplify's managed sign-in can act as an OAuth server is untested, and coding agents accept a token in a header. How Claude's apps connect, with OAuth or a token in a request header, is decided later ([Vision](../vision.md#open-questions), question 5). |
| Drafts that the agent publishes | More state, and an agent that forgets to publish leaves the user with nothing. Every write is visible at once instead (MCP-16). |
| Only whole feeds, like a file | A typo fix would cost the agent the whole course again. `update_source` takes small changes. |
| Reading the user's other sources or progress | Not needed to write hosted sources, and it would widen what a leaked token reveals. Progress could feed a later milestone. |
| Agents removing sources the user added | Removing deletes progress (HOST-13); only the user decides that, in the app. |
| A separate Lambda function | It would repeat the source function's storing, checks, limits and IAM role. The source function serves `/mcp` from the same code. |
| The function URL as the address | It changes when the function is created again, breaking every agent's configuration. |
| An API Gateway custom domain | It costs per request after the first year, where CloudFront's free tier stays. |
| Server-sent events and sessions | Every tool answers at once, and a stateless server runs on any Lambda instance. |
| Tokens that never expire | A forgotten token would work for good. See MCP-2. |
