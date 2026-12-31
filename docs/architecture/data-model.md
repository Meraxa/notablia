---
type: Explanation
title: Data model
description: The PostgreSQL tables behind sources and subscriptions, who can read and write them, and how long they are kept.
status: draft
tags: [architecture, postgres, data-model, row-level-security]
---

# Data model

The backend stores what a user's devices need to agree on: which sources the user has, and which version of each the user accepted.
Scheduling runs on the device ([Technology stack](./stack.md)); the account keeps the learning events, which every device replays ([Sync](./sync.md)).

The tables are created by the migrations in `apps/web/migrations/`, each table followed by its grants, row-level security and policies in the migration that creates it.
`feeds`, `feed_versions`, `item_revisions`, `feed_version_items` and `subscriptions` are created together in the first one: the shared tables' policies read `subscriptions`, and `subscriptions` references `feeds` and `feed_versions`, so no order of separate files would work.
Later migrations add tables, columns, policies and functions; an applied migration is never edited.
`service_role` gets every privilege on new tables through the platform's default privileges and bypasses row-level security, so the migration grants only `authenticated`.

```mermaid
erDiagram
    feeds ||--o{ feed_versions : "is read as"
    feed_versions |o--o{ feeds : "is the newest of"
    feed_versions ||--o{ feed_version_items : contains
    item_revisions ||--o{ feed_version_items : "is used by"
    feeds ||--o{ subscriptions : "is subscribed by"
    feed_versions ||--o{ subscriptions : "is accepted by"
    item_revisions ||--o{ item_revision_media : uses
    media ||--o{ item_revision_media : "is used by"
```

## Tables

### `feeds`

One row per normalized feed URL (SRC-7), shared by every user who subscribes to it, and one row per hosted source, which only its owner subscribes to ([Hosted sources](./hosted-sources.md)).

| Column | Type | Notes |
| --- | --- | --- |
| `id` | `uuid` | Primary key |
| `url` | `text` | Normalized URL, unique; null for a hosted feed |
| `owner_id` | `text` | The owner of a hosted feed (HOST-15), null for a feed with a URL. A feed has a URL or an owner, never both |
| `origin` | `text` | `file` or `agent` for a hosted feed, whichever created it (HOST-6), and `repository` from its first upload on (UP-9); null for a feed with a URL |
| `newest_version_id` | `uuid` | The version the last successful fetch stored or found (UPD-3), or for a hosted feed the last file, agent's write or upload (HOST-7, MCP-16, UP-8); `(newest_version_id, id)` references `feed_versions (id, feed_id)` |
| `etag`, `last_modified` | `text` | The validators of the last successful fetch, or null (UPD-3) |
| `fetched_at` | `timestamptz` | When a preview or a check last fetched the feed, successfully or not (UPD-2), or when a repository last uploaded it (UP-9); null for other hosted feeds |
| `fetch_error` | `text` | The reason the fetches fail, as the source function's error code with its detail in JSON, such as `{"error":"not-reachable","detail":"The server answered 404 Not Found."}`, or null (UPD-4) |
| `failing_since` | `timestamptz` | When the fetches began to fail, or null (UPD-23) |
| `created_at` | `timestamptz` | |

A trigger on `subscriptions` refuses a subscription to a hosted feed by anyone but its owner, one with **Update automatically** unless the feed comes from a repository (UP-11), and a user's subscription to a 51st feed they own (DATA-3, HOST-4, HOST-10).
It checks what the policies can't: they see a feed only through the user's own subscriptions (DATA-2), so not yet the feed of a new one.

### `feed_versions`

One row per distinct content of a feed ([Versions and the content hash](./feed-format.md#versions-and-the-content-hash)).

| Column | Type | Notes |
| --- | --- | --- |
| `id` | `uuid` | Primary key |
| `feed_id` | `uuid` | References `feeds` |
| `content_hash` | `text` | Unique together with `feed_id` and `reader` |
| `reader` | `integer` | The reader that stored the version (DATA-5) |
| `format` | `integer` | The feed's `format` |
| `title`, `author`, `homepage`, `language`, `description`, `license` | `text` | From `source`; all but `title` and `language` can be null |
| `credits` | `jsonb` | `source.credits` as the feed gives it (FEED-15), or null |
| `item_count` | `integer` | Items that can be learned |
| `skipped_count` | `integer` | Items left out of learning (FEED-5) |
| `fetched_at` | `timestamptz` | When the version was first read |
| `read_at` | `timestamptz` | When a preview or an update check last read it (DATA-7) |

`(id, feed_id)` is unique too, so a subscription can reference both.

### `item_revisions`

The content of each revision, stored once however many feeds and versions use it.

| Column | Type | Notes |
| --- | --- | --- |
| `revision` | `text` | Primary key, `sha256:…` (FEED-6) |
| `kind` | `text` | The item's kind ([Item kinds](./item-kinds.md)) |
| `content` | `jsonb` | The kind's content, exactly the fields its revision covers (KIND-3): for a concept `{ term, body }`. Media objects keep their `sha256` and `alt`, not their `src`. |

### `feed_version_items`

Which items a version holds, in feed order.

| Column | Type | Notes |
| --- | --- | --- |
| `version_id` | `uuid` | References `feed_versions`; primary key together with `item_id` |
| `item_id` | `text` | The item's ID in the feed (FEED-2) |
| `position` | `integer` | The item's place in the feed |
| `revision` | `text` | References `item_revisions` |
| `policy` | `text` | `memorize` |
| `url` | `text` | The item's link, or null |

Items left out of learning (FEED-5) are not stored here; a newer reader that can learn them stores a new version (DATA-5).

### `subscriptions`

A user's sources.

| Column | Type | Notes |
| --- | --- | --- |
| `id` | `uuid` | Primary key |
| `owner_id` | `text` | The user, `auth.uid()` by default |
| `feed_id` | `uuid` | References `feeds`; unique together with `owner_id` (SRC-7) |
| `accepted_version_id` | `uuid` | The accepted copy; `(accepted_version_id, feed_id)` references `feed_versions (id, feed_id)`. Null while an agent's new source waits to be added (HOST-17) |
| `auto_update` | `boolean` | **Update automatically** (UPD-17); false by default |
| `paused_until` | `timestamptz` | When the pause ends, `infinity` until the user resumes, or null (SRC-20) |
| `updated_at` | `timestamptz` | When the last update was accepted, or null (UPD-13) |
| `updated_new`, `updated_changed`, `updated_removed` | `integer` | The last update's counts, or null (UPD-13) |
| `created_at` | `timestamptz` | |

### `media` and `item_revision_media`

The media files notablia has copied or received ([Media](./media.md)), each stored once, and which item revisions use them.
The files themselves are in the media bucket under `media/<sha256>`.

| Column | Type | Notes |
| --- | --- | --- |
| `media.sha256` | `text` | Primary key, 64 lowercase hex digits |
| `media.type` | `text` | The recognized type, such as `image/webp` or `audio/mpeg` (MEDIA-3) |
| `media.bytes` | `integer` | The file's size |
| `media.stored_at` | `timestamptz` | When the file was in the bucket, or null while it is on its way |
| `media.deleting_at` | `timestamptz` | When the function began to delete the unused file, or null |
| `item_revision_media.revision` | `text` | References `item_revisions`; primary key together with `sha256` |
| `item_revision_media.sha256` | `text` | The file the revision uses; not a reference, since the file arrives after the revision (MEDIA-6) |

`media_uploads` holds the files users uploaded: the owner, the SHA-256 and the time, one row per user and file (UP-6, UP-7).
A row is deleted once a version of the user's hosted feeds uses the file, which then shows that they have it, or a day after the upload.

`media_copies` holds, per version, each file still to copy or that failed: the version, the SHA-256, the absolute address to fetch it from (MEDIA-2), whether it failed and why, and the time of the last try (MEDIA-7).
The address belongs to the version, not the revision: two feeds can share a revision and keep its file in different places.
A row is deleted once the file is stored, and with its version.

### `settings`

A user's settings ([Settings](./settings.md)), one row per setting the user changed.

| Column | Type | Notes |
| --- | --- | --- |
| `owner_id` | `text` | The user, `auth.uid()` by default; primary key together with `name` |
| `name` | `text` | The setting, such as `session-size` |
| `value` | `jsonb` | Its value |
| `changed_at` | `timestamptz` | When the user changed it, by the device's clock (SET-2) |

`save_settings(changes)` stores each change only if it is more recent than the stored one, and refuses a name it doesn't know or a value out of range (SET-1, SET-5). It returns all of the user's settings afterwards, so one call sends and reads.
A change dated in the future counts as made now: a device whose clock is ahead can't block later changes.
Signed-in users execute it. It runs with its owner's rights and writes only the caller's rows (`auth.uid()`), because users have no other write access to the table (DATA-8).

### `learning_events`

A user's learning events ([Sync](./sync.md)): every rating (SCH-15), every feedback on a quote (RES-6), every reset of an item's or a lesson's skill (UPD-11, CRS-20) and every mark of a skill and its taking back (SCH-25, SCH-30), from every device.

| Column | Type | Notes |
| --- | --- | --- |
| `owner_id` | `text` | The user; primary key together with `number`. Deleted with the user |
| `number` | `bigint` | 1, 2, 3, … per user, in the order the backend stored the events (SYNC-3) |
| `id` | `uuid` | The event's ID from the device (UUIDv7); unique per user (SYNC-2) |
| `kind` | `text` | `review`, `resurface`, `reset`, `study` (CRS-9), `mark` or `unmark` (SCH-25) |
| `skill_id` | `text` | The skill (SCH-15), quote (RES-6) or lesson (CRS-9): `<feed ID>/<item ID>/<skill>` (KIND-7), at most 198 characters |
| `revision` | `text` | The item's revision when it was answered, `sha256:…` (FEED-6) |
| `rating` | `smallint` | 1 to 4 for a review (Again to Easy); empty otherwise |
| `feedback` | `text` | `less`, `fine` or `more` for a feedback; empty otherwise |
| `shown_at` | `timestamptz` | When the card or quote was shown, or the reset made, or the item marked or taken back, by the device's clock (SYNC-4) |
| `answered_at` | `timestamptz` | When it was rated, the feedback given, the reset made or the item marked or taken back, by the device's clock (SYNC-4) |
| `utc_offset` | `smallint` | The device's offset from UTC then, in minutes east of UTC, −720 to 840 (DEV-13) |
| `stored_at` | `timestamptz` | When the backend stored it |

`save_learning_events(events)` stores up to 500 events of the caller in one transaction and returns their count.
It skips events whose ID the user already has and events that name a skill of a feed that no longer exists (SYNC-2, HOST-14), refuses the whole request when an event can't be read, including a skill ID or a revision of the wrong form, and moves times later than now to now (SYNC-4). A `mark` or `unmark` event, like a `reset` or a `study` event, has neither a rating nor a feedback, and both its times are when it happened (SCH-25).
It numbers the new events after the highest number the user's events ever had (`learning_event_numbers`), in the order they happened, and takes a lock per user first, so two uploads of the same user are stored one after the other (SYNC-3).
Signed-in users execute it. It runs with its owner's rights and writes only the caller's rows (`auth.uid()`), because users have no other write access to the table (DATA-9).
Devices read the table through the Data API, ordered by `number` (SYNC-5); the primary key serves that order.

### `learning_event_numbers`

One row per user with learning events: the highest number any of them ever had (SYNC-3).
Removing a hosted source deletes its events (HOST-13), and with them, possibly, the highest number in the table; this row keeps it, so it is never given again.
Only `save_learning_events` reads and writes it. No one has a grant on it except `service_role`.

| Column | Type | Notes |
| --- | --- | --- |
| `owner_id` | `text` | The user, primary key. Deleted with the user |
| `highest` | `bigint` | The highest number given so far |

### `source_previews`

One row per preview a user asked for, so the source function can limit them (SRC-5).
Rows older than an hour are deleted with the user's next preview.

| Column | Type | Notes |
| --- | --- | --- |
| `id` | `bigint` | Primary key, generated |
| `owner_id` | `text` | The user who asked; deleted with the user |
| `requested_at` | `timestamptz` | |

### `access_tokens`

A user's access tokens for the MCP server ([MCP server](./mcp-server.md#access-tokens)).

| Column | Type | Notes |
| --- | --- | --- |
| `id` | `uuid` | Primary key |
| `owner_id` | `text` | The user; deleted with the user |
| `name` | `text` | 1 to 60 characters (MCP-2) |
| `token_hash` | `text` | The token's SHA-256 in hexadecimal; unique. Users can't read it (DATA-10) |
| `created_at` | `timestamptz` | |
| `expires_at` | `timestamptz` | 30, 90 or 365 days after `created_at` (MCP-2) |
| `last_used_at` | `timestamptz` | When the MCP server last accepted it, to the hour, or null (MCP-1) |

`create_access_token(name, days)` checks the name, the days and the limit of 10 tokens that haven't expired (MCP-4), stores a new token's hash and returns the token.
Signed-in users execute it. It runs with its owner's rights and writes only the caller's rows (`auth.uid()`), because users can't insert into the table.

### `agent_writes`

One row per write of a user's agents, so the source function can limit them (MCP-18).
Rows older than an hour are deleted with the user's next write.

| Column | Type | Notes |
| --- | --- | --- |
| `id` | `bigint` | Primary key, generated |
| `owner_id` | `text` | The user whose token wrote; deleted with the user |
| `written_at` | `timestamptz` | |

### `source_checks`

One row per user who asked for an update check, so the source function can limit them (UPD-24).

| Column | Type | Notes |
| --- | --- | --- |
| `owner_id` | `text` | Primary key; the user who asked; deleted with the user |
| `checked_at` | `timestamptz` | When the user's last check that ran began |

### `feed_upload_parts`

The items of a feed that is too large for one request, on their way into the database (DATA-11).
A row exists only while its feed is being stored; what an interrupted upload leaves is deleted after an hour (DATA-7).

| Column | Type | Notes |
| --- | --- | --- |
| `upload_id` | `uuid` | One upload; primary key with `part` |
| `part` | `integer` | The part's place, from 0 |
| `content` | `text` | A piece of the items' JSON |
| `uploaded_at` | `timestamptz` | |

## Functions

The source function calls these database functions, so that what belongs together is written in one transaction.

| Function | Does |
| --- | --- |
| `store_feed_version(...)` | Stores a feed's URL, and, if its content hash is new for the current reader, the version, its item revisions and its items, in one transaction. Marks the version as read now, makes it the feed's newest version with the fetch's validators, and clears a failure (UPD-3, UPD-4). Returns the feed's and the version's IDs. Two previews of the same new version at once store it once. For a file or an agent's write, it takes the owner and the origin instead of a URL and stores a new hosted feed, or the ID of the owner's hosted feed and stores a new version of it (HOST-2, HOST-7, MCP-16). With the ID, it also takes the version the write started from, and stores nothing when the feed's newest version is another one by then (MCP-17). For an agent's new source, it inserts the waiting subscription too (HOST-17). It links each revision to the files it uses, and stores a hosted feed's version only when its owner has each of them (MEDIA-13). |
| `store_feed_part(upload, part, content)` | Keeps a part of the items of a feed that is too large for one request (DATA-11). |
| `store_feed_version_from_parts(upload, parts, version)` | Puts the parts of an upload together, deletes them, and calls `store_feed_version` with these items and the arguments in `version`, in one transaction. Stores nothing unless all parts are there (DATA-11). |
| `store_upload(upload, parts, version, review)` | Stores a repository's version like `store_feed_version_from_parts`. In the same transaction, it marks the feed as one from a repository (UP-9), adds a new source (UP-10), and accepts the version with its counts while **Update automatically** is on, which the first upload switches on (UP-11). Returns the feed's ID, what happened, and how many items are new, changed and removed (UP-8). With `review`, it accepts nothing: a new source waits to be added, a change waits as an update, and **Update automatically** goes off (UP-13). |
| `count_changes(from, to)` | Counts the new, changed and removed items between two versions, as `compareVersions` of `@notablia/feed` does (UPD-5). `store_upload` calls it. |
| `user_media(owner, hashes)` | Returns those of the files the user has, with their sizes: what they uploaded and what their hosted feeds use (UP-6). |
| `begin_media_upload(owner, hash, type, bytes, limit)` | Records that the user sent a file, unless their files that no source uses yet would pass `limit`, or the file is being deleted (UP-7). Returns whether the bucket still needs it. |
| `finish_media_upload(hash)` | Marks a file as stored, once it is in the bucket. |
| `claim_unused_media(limit)` | Deletes the upload records older than a day, marks up to `limit` files that nobody uses or uploaded as being deleted, and returns them (MEDIA-8, UP-7). One that was never deleted is returned again after 10 minutes. It waits for versions being stored, so it never takes a file they use. |
| `forget_media(hashes)` | Deletes the rows of files that are gone from the bucket. |
| `record_feed_fetch(feed, outcome)` | Records a check's fetch that stored nothing: a `304`, which marks the newest version as read now, or a failure with its reason, which keeps `failing_since` if it is already set (UPD-3, UPD-4). |
| `hosted_sources(owner)` | Returns the user's subscriptions to the feeds they own, each with its feed and origin, its accepted version and that version's content hash, and its newest version with its content hash, title, author and item counts by policy, for HOST-4, HOST-5, HOST-7 and the MCP server's tools (MCP-13 to MCP-17). A waiting source has no accepted version (HOST-17). |
| `feeds_to_check(owner, reader, limit)` | Returns up to `limit` feeds of the user's subscriptions that UPD-2 fetches, least recently fetched first, and marks them as fetched now, so two checks at once don't fetch a feed twice. The source function calls it for each batch it fetches, so a feed it doesn't reach stays due. |
| `record_source_preview(owner, limit)` | Deletes the user's previews older than an hour, and records a new one unless the user already has `limit`. Returns whether it recorded one. A user's calls run one after another, so parallel previews can't pass the limit. |
| `record_source_check(owner, seconds)` | Records a check for the user unless their last one began less than `seconds` ago. Returns whether it recorded one. Two checks at once record one: the second waits for the first's row and finds it recent (UPD-24). |
| `delete_unused_feed_data()` | Deletes the versions, feeds, item revisions and upload parts that DATA-7 no longer keeps. The source function calls it with every preview, every check, every agent's write and every upload, and then deletes unused files (`claim_unused_media`). |
| `access_token_owner(hash)` | Returns the owner of the token with this hash if it hasn't expired, and sets its `last_used_at` to now when that is more than an hour ago (MCP-10). |
| `record_agent_write(owner, limit)` | Deletes the user's writes older than an hour, and records a new one unless the user already has `limit`. Returns whether it recorded one. A user's calls run one after another (MCP-18). |
| `discard_waiting_source(owner, feed)` | If the user owns the hosted feed and their subscription to it still waits (HOST-17), deletes both with the feed's versions and their items. Returns whether it deleted them (`discard_source`). |

Only `service_role` can execute them.

Users execute one more function, which runs with its owner's rights and acts only on the caller's rows (`auth.uid()`):

| Function | Does |
| --- | --- |
| `remove_hosted_source(feed)` | If the caller owns the hosted feed, deletes their subscription to it, the feed with its versions and their items, and the caller's learning events that name one of its skills, in one transaction (HOST-13). Returns whether it removed the feed. It takes the lock per user that `save_learning_events` takes, so an upload of the same user waits for it and then finds the feed gone (HOST-14). |

## Rules

| ID | Rule |
| --- | --- |
| DATA-1 | Only `service_role`, used by the source function, writes `feeds`, `feed_versions`, `item_revisions`, `feed_version_items`, `media`, `item_revision_media`, `media_uploads` and `media_copies`, and reads or writes `source_previews`, `source_checks`, `agent_writes` and `feed_upload_parts`. Only `service_role` executes the database functions of the source function (see [Functions](#functions)). |
| DATA-2 | A user reads a feed, its versions and their items only while subscribed to that feed. |
| DATA-3 | A user reads, inserts, updates and deletes only their own subscriptions, and only with `owner_id` set to themselves. A user subscribes to a hosted feed only if they own it (HOST-15). A user updates only `accepted_version_id`, `auto_update`, `paused_until` and the last update's columns, and switches on `auto_update` for a hosted feed only if it comes from a repository (HOST-10, UP-11). A subscription's accepted version belongs to its feed. A user never inserts a subscription without an accepted version, nor empties one; only `store_feed_version` and `store_upload` create a waiting one (HOST-17, UP-13). |
| DATA-4 | `anon` can read and write none of these tables. |
| DATA-8 | A user reads and writes only their own settings, and writes them only through `save_settings`. |
| DATA-9 | A user reads only their own learning events, and writes them only through `save_learning_events`. No one changes or deletes an event, except by deleting the user, or by removing a hosted source, which deletes its events through `remove_hosted_source` (HOST-13). No user reads or writes `learning_event_numbers`. |
| DATA-10 | A user reads only their own access tokens, and of them only `id`, `name`, `created_at`, `expires_at` and `last_used_at`, never `token_hash`. A user creates tokens only through `create_access_token` and deletes only their own. No one changes a token. Only `service_role` finds a token's owner (`access_token_owner`). |
| DATA-5 | A version is identified by its feed, its content hash and its reader: `READER` of `@notablia/feed`, a number that goes up whenever the backend learns a new kind or policy. A feed read by a newer reader becomes a new version, even when its file hasn't changed. |
| DATA-6 | An item revision is stored only after the backend recomputed it from the item's content (FEED-6). Items the backend can't learn yet are not stored at all. |
| DATA-7 | A version is kept while a subscription accepts it, and for a day after a preview or an update check last read it. Other versions are deleted with their items. A feed is deleted once no subscription uses it and none of its versions is kept, an item revision once no version uses it, and a media file with its object in the bucket once no item revision uses it (MEDIA-8) and nobody uploaded it in the last day (UP-7). A revision that a learning event names is kept too. A feed's newest version is kept while a subscription uses the feed, and a feed is kept while a learning event names one of its skills (KIND-7). A subscribed hosted feed keeps only its accepted and its newest version: a version that a newer file or agent's write replaced is deleted at once (HOST-9, MCP-16). The parts of an upload that was never finished are deleted after an hour (DATA-11). |
| DATA-11 | The source function stores every feed FEED-3 allows. A request to the Data API that is signed for `service_role` holds at most 1 MiB, so when a version with its items needs more, the function sends the items' JSON as text in parts, one after another, and then stores the version from them. The version is stored whole or not at all. |

**Why DATA-5:** items that can't be learned yet (FEED-5) count toward the content hash but aren't stored.
Without the reader, reading the same file after the backend learns their kind would find the old version, and those items would never arrive.
With it, they reach subscribers as new items of a new version, through the usual content update ([Content updates](./content-updates.md)).
So the update check reads a feed again, whatever its ETag says, when its newest version has an older reader.

**Why DATA-6:** `item_revisions` is shared by every feed, and the first write of a revision wins.
A revision stored without being checked would let one feed decide what another feed's item says.

**Why DATA-11:** the limit is a [quota of Amplify](https://docs.aws.amazon.com/amplify/latest/userguide/quotas-chapter.html) that can't be raised, and a list of a few thousand words passes it.
Text can be split anywhere, while a single long lesson can be larger than a request.

**Why DATA-7:** a preview stores whatever an address serves, before anyone decides to add it ([Sources](./sources.md)).
Without cleanup, one account could store 30 versions of up to 5 MB an hour for good, for example from a feed that changes on every read, and a full database stops the service for everyone.
With it, what an account leaves behind is bounded by a day of previews, and every version a user learns from stays.
The day lets a user add a version they previewed, even after the feed changed.
Few versions also keep DATA-2's policies cheap: they look at every version of a subscribed feed.
A feed outlives its subscriptions while events name its skills, so a user who removes a source and adds it again gets the same feed and the same skill IDs back (SRC-24).
When an account is deleted (M13), its subscriptions and events go with it, and DATA-7 removes what nobody else uses.

## Public feeds and owned feeds

Every feed with a URL is public: anyone who enters its URL gets the same content.
Common feeds, which notablia publishes from its own repository (M7a), are such public feeds too.
That is why DATA-3 lets a user subscribe to any public feed whose ID they know; an ID is no secret.

A hosted feed has no URL but an owner, and only its owner can subscribe to it (HOST-15).
Its versions come from the owner's files, from agents writing through notablia's MCP server ([MCP server](./mcp-server.md)) and from the owner's repositories ([Uploads](./uploads.md)); each becomes a new version the owner accepts like any other update ([Hosted sources](./hosted-sources.md)), an upload by itself (UP-11).
Because a hosted feed is stored like any other, its accepted version can be exported as a `learn.json` that follows the [feed format](./feed-format.md) (HOST-11).

## How the rules are checked

- `apps/web/e2e/data/sources-access.spec.ts` runs against the local stack's Data API as `service_role`, as two users and signed out, and checks that each one reads and writes exactly what DATA-1 to DATA-4 allow. SQL can't stand in for a user: it bypasses row-level security.
- The Data API answers every refused write with `WRITE_CONFLICT`, whatever the constraint or policy, so the tests pair each refused write with one that succeeds.
- `aws amplifygen3 local db lint` reports no table without row-level security and no unindexed foreign key.
- End-to-end tests against the local stack call the database functions as `service_role`: the same file read by a newer reader makes a new version (DATA-5), and versions, feeds and item revisions are deleted exactly when DATA-7 no longer keeps them.
- Unit tests in `packages/sources` check that each request stays within the limit, whatever characters a feed holds, and that the parts add up to its items. End-to-end tests store a file of 10,000 items and almost 5 MB, and check that an incomplete upload stores nothing (DATA-11).
- Unit tests in `packages/sources` check that only items whose revision was recomputed reach the store (DATA-6).
- End-to-end tests against the local stack check that a user reads only their own learning events and can't write, change or delete them except through `save_learning_events` (DATA-9), with the rules of [Sync](./sync.md).
- End-to-end tests against the local stack check that a user subscribes to a hosted feed only as its owner, never switches on `auto_update` for one, never inserts or empties a waiting subscription (DATA-3), and deletes events only through `remove_hosted_source`, and only their own (DATA-9), with the rules of [Hosted sources](./hosted-sources.md).
- End-to-end tests against the local stack check that a user reads only their own tokens without their hashes, creates them only through `create_access_token` and deletes only their own (DATA-10), with the rules of [MCP server](./mcp-server.md).

## Not chosen

| Option | Why not |
| --- | --- |
| Copying a feed's items per user | The same feed would be stored once per subscriber, and the comparison of updates would have to run once per copy. |
| Storing the items as one JSON document per version | Revisions shared between versions would be stored again with every version, and updates compare item by item. |
| Storing items that can't be learned yet as they are, and checking them once their kind is learned | Every new kind would need a backfill over all stored versions, and the backend would keep content nobody checked. |
| Keeping every version for good | Previews would let any account fill the database, and DATA-2's policies would slow down with every version. |
| Storing a feed only when the user selects **Add** | The feed would be fetched twice or held somewhere between preview and Add. The cleanup reaches the same with one path. |
