---
type: Explanation
title: Uploads
description: How a private repository uploads its feed and its sounds by itself - the upload tool, the access token, the two steps of an upload, which source it updates, and what the user sees in the app.
status: draft
tags: [architecture, uploads, sources, hosted, media, tokens]
---

# Uploads

A private repository, such as a vocabulary list, has no public address notablia could fetch its feed from.
It uploads the feed instead, with its sounds, each time it changes.
The source this makes is a hosted source ([Hosted sources](./hosted-sources.md)): notablia keeps its feed, and only its owner can read it (HOST-15).
[Upload a source from a private repository](../guide/authors/upload-from-a-repository.md) describes what users do.

## How an upload runs

```mermaid
sequenceDiagram
    participant Repo as Repository (upload.mjs)
    participant Fn as Source function (Lambda)
    participant S3 as Media bucket
    participant DB as Data API (Postgres)
    participant App
    Repo->>Fn: POST /upload/files: the hashes the feed names, with the access token
    Fn-->>Repo: the hashes notablia doesn't have from this user
    loop each missing file
        Repo->>Fn: PUT /upload/files/{sha256}
        Fn->>Fn: check hash, type and size
        Fn->>S3: store media/{sha256}
    end
    Repo->>Fn: POST /upload?source={id}: the feed, compressed
    Fn->>Fn: check the feed and that every file is there
    Fn->>DB: store the version, and accept it
    Fn-->>Repo: what changed
    App->>DB: next read of the subscriptions (DEV-5)
```

The files go first, so a version never names a file that isn't there.
An upload that breaks off changes nothing the user sees, and the next one sends only what is still missing.

## Rules

### The tool

| ID | Rule |
| --- | --- |
| UP-1 | `scripts/upload.mjs` of the `notablia-feed` skill (HOST-16) uploads the `learn.json` next to it. It is one file that needs only Node, like `vocabulary.mjs`, and works for any feed. It reads the access token from the environment variable `NOTABLIA_TOKEN`, and never writes it anywhere. |
| UP-2 | The file `notablia.json` in the repository names the source the repository uploads to: `{ "source": "<source ID>" }`. It is no secret and is committed. |
| UP-3 | Without `notablia.json`, the tool looks for the user's sources from files, from agents and from repositories with the feed's title. In a terminal, it lists them, and asks which one to update or whether to add a new one. Where nobody can answer, as in CI, it updates the only one, and stops at several, with their IDs. Without any, it adds a new source. `--source <ID>` and `--new` answer beforehand. After the upload, it writes `notablia.json`. |
| UP-4 | Before it sends anything, the tool checks that each file the feed names, those in the steps of a lesson included, lies in the repository with the hash the feed gives. It sends 4 files at a time, tries a failed one 3 times, and ends with what changed, such as "English vocabulary: 12 new, 1 changed, 0 removed, 12 sounds uploaded.", with "24 files uploaded." instead when pictures are among them, or with the first error and a failed exit. A new source is sent only once, since its answer may just have got lost. When something else than notablia answers, such as a company network's block page, it says so. |
| UP-12 | The skill holds the workflow `scripts/upload.yml` for GitHub Actions: with each push to `main` and by hand, it builds the list, uploads it, and commits the IDs of new words (VOC-15) and `notablia.json`. One runs at a time. The token is the repository's secret `NOTABLIA_TOKEN`. |
| UP-13 | `--review` is for content the user hasn't seen, such as a course with pictures that an agent wrote. A new source then waits until the user adds it, like an agent's (HOST-17), and a new version of an existing one waits as an update (UPD-7), with **Update automatically** off from then on. The tool ends with "It waits in notablia until you add it." or "It waits in notablia until you accept it." The `notablia-feed` skill tells agents to use it for everything they write themselves. |

**Why `--review` (UP-13):** the user reviews what an agent wrote before learning it ([Vision](../vision.md#courses-and-lessons)).
An upload normally skips that, because the user has seen the changes in git; a folder an agent filled has no such review.

**Why ask for the source (UP-3):** the user may have added the list from a file before.
A second source would start every word from the beginning, and put each one into sessions twice.

**Why the workflow commits (UP-12):** a word added on GitHub's website gets its ID there.
If the ID weren't kept, correcting the word would give it another one, and its progress would be gone.
A commit with the workflow's own token starts no further run.

**Why the title is enough in CI (UP-3):** the first upload has to work without a computer that reaches notablia; some company networks block new websites.
A repository and a source of the same user with the same title are the same list in all likelihood, and an upload deletes no progress: words that leave the source come back with theirs (UPD-16).
The title decides only once, since the workflow commits `notablia.json`.

### The function

| ID | Rule |
| --- | --- |
| UP-5 | Every request needs an access token, checked as for the MCP server (MCP-10). The production address is `https://mcp.notablia.dev/upload`, next to the MCP server's. `?branch=<branch>` at the function's own address reaches a preview's backend, as `/mcp/<branch>` does (MCP-9). An error is answered as `{ "error": "<sentence>" }`, which the tool shows as it is. `GET /upload` lists the user's hosted sources, each with its ID, title, origin and number of items and whether the user added it, for UP-3. |
| UP-6 | `POST /upload/files` takes up to 10,000 SHA-256 hashes a feed names, of which the tool sends 5,000 at a time, and answers with those the user still has to send: every file that neither a hosted source of the user uses nor the user uploaded in the last day. It doesn't say whether another user has the file. A source with an address doesn't count, since anyone can name a hash in a feed they publish. |
| UP-7 | `PUT /upload/files/<sha256>` stores one file after checking its hash, type and size (MEDIA-3). An uploaded file is at most 4 MB, because a function URL takes 6 MB with the file encoded as text. A user's files that no source uses yet are at most 300 MB together, and are deleted after a day. While notablia deletes an unused copy of the same file, it answers 503, and the tool tries again (UP-4). |
| UP-8 | `POST /upload` takes the feed, compressed and checked like a file (HOST-2, HOST-3), and stores it as the newest version of the source in `?source=`, or as a new one without it. If a file is missing, it stores nothing and names the first one. It counts as one write of MCP-18. A new source counts towards HOST-4. It answers with the source's ID and title, what happened (`added`, `updated`, `waits` for the user's review, `waits-to-be-added` for a source the user hasn't added yet (UP-13), or `unchanged` for a feed equal to the newest version), and how many items are new, changed and removed compared with the newest version until then. |

**Why the user sends a file that someone else already uploaded (UP-6):** otherwise, anyone who knows a file's hash could name it in a feed and download it.
Sending it proves that they have it. The bucket still stores it once.

**Why through the function and not straight to S3:** one place checks the hash, the type and the size.
A list of 6,000 words takes a few minutes the first time, and a few seconds after that.

### In the app

| ID | Rule |
| --- | --- |
| UP-9 | A source is **from a repository** from its first upload on, also one that came from a file or an agent before. Its items keep their IDs, and so their progress. Its panel says "Uploaded by your repository on 25 December.", with the day of the last upload. Like any hosted source's panel, it has **Export**, and **Remove** deletes the source for good (HOST-11 to HOST-13). It has no **Update from a file**, and `update_source` answers "A repository uploads this source. Change it there." |
| UP-10 | A new source from an upload is added at once, without waiting for the user as an agent's does (HOST-17), unless it was uploaded with `--review` (UP-13). |
| UP-11 | A source from a repository has **Update automatically** (UPD-17), switched on by its first upload, unless that asked for a review (UP-13). While it is on, an upload accepts its version in the same transaction, with no item started over. While it is off, the version waits as an update (UPD-7). The switch's hint says so: "What your repository uploads counts from your next session. Your progress is kept.", or "What your repository uploads waits until you accept it." |

**Why at once (UP-10, UP-11):** the user started the upload and has seen the changes in git.
Asking again in the app would be a second review of the same change.

**Why nothing else may change such a source (UP-9):** an upload replaces the whole feed, so a change made in notablia would be gone with the next one.

## Storage

- `feeds.origin` says `repository` for a source of UP-9.
- `feeds.fetched_at` is the time of the last upload (UP-9).
- `media_uploads` holds which user uploaded which file and when, for UP-6 and UP-7 ([Data model](./data-model.md#media-and-item_revision_media)).
- The files are in the media bucket ([Media](./media.md#storage)).

**Why the database knows each file twice, before and after the bucket has it:** a transaction can't cover S3.
So the function records a file in the database first, then puts it into the bucket, then marks it as stored; it deletes in the reverse order, and marks the file as being deleted first.
Whatever breaks off in between, no source ever counts on a file that isn't there.

## How the rules are checked

- Unit tests of the tool run it against the function's own code on a local server: the first upload, `notablia.json`, a missing file, a wrong hash, a failed request that is tried again, a blocked address, and an answer for each question (UP-1 to UP-4). A test checks that the guide shows the skill's workflow (UP-12).
- Unit tests in `packages/sources` check the token, each limit and each error with a stubbed store (UP-5 to UP-8).
- End-to-end tests against the local stack check that a user can't claim another user's file, that an unused one is deleted, and that an upload to a source from a file switches on **Update automatically** (UP-6, UP-7, UP-9 to UP-11). Another one, in the browser, checks that a word's progress stays when a repository takes over its list, and that an upload waits once the user switches **Update automatically** off.

## Trade-offs

- **A token can change what the user learns.** An agent's change waits for review, but an upload with the same token doesn't while **Update automatically** is on. The user can switch it off and see when the source last changed in its panel, or revoke the token in **Agents and repositories**.
- **The sounds and pictures are kept twice,** in the repository and in notablia. The repository stays complete without notablia.
- **A token expires after a year at the latest** (MCP-2). The upload then fails in CI, which GitHub reports by email.

## Not chosen

| Option | Why not |
| --- | --- |
| A `learn` command line program to install | A package to publish and keep up to date, for one command. A file in the repository needs nothing installed. |
| Presigned addresses to upload straight to S3 | The function would have to check every file afterwards, and to clean up those that fail. It becomes useful with files over 4 MB. |
| Uploading through the MCP server | Its tools carry text; thousands of sounds would go through an agent's context. |
| GitHub's OpenID Connect instead of a token | No secret to renew, but it only works on GitHub and needs a way to connect a repository with an account. |
| Matching the source by its title each time | A corrected title would create a second source. |
