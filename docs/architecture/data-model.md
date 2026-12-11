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

The tables are created together in one migration in `apps/web/migrations/`, each followed by its grants, row-level security and policies: the shared tables' policies read `subscriptions`, and `subscriptions` references `feeds` and `feed_versions`, so no order of separate files would work.
`service_role` gets every privilege on new tables through the platform's default privileges and bypasses row-level security, so the migration grants only `authenticated`.

```mermaid
erDiagram
    feeds ||--o{ feed_versions : "is read as"
    feed_versions ||--o{ feed_version_items : contains
    item_revisions ||--o{ feed_version_items : "is used by"
    feeds ||--o{ subscriptions : "is subscribed by"
    feed_versions ||--o{ subscriptions : "is accepted by"
    item_revisions ||--o{ item_revision_media : uses
    media ||--o{ item_revision_media : "is used by"
```

## Tables

### `feeds`

One row per normalized feed URL (SRC-7), shared by every user who subscribes to it.

| Column | Type | Notes |
| --- | --- | --- |
| `id` | `uuid` | Primary key |
| `url` | `text` | Normalized URL, unique |
| `created_at` | `timestamptz` | |

### `feed_versions`

One row per distinct content of a feed ([Versions and the content hash](./feed-format.md#versions-and-the-content-hash)).

| Column | Type | Notes |
| --- | --- | --- |
| `id` | `uuid` | Primary key |
| `feed_id` | `uuid` | References `feeds` |
| `content_hash` | `text` | Unique together with `feed_id` and `reader` |
| `reader` | `integer` | The reader that stored the version (DATA-5) |
| `format` | `integer` | The feed's `format` |
| `title`, `author`, `homepage`, `language` | `text` | From `source`; `author` and `homepage` can be null |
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
| `accepted_version_id` | `uuid` | The accepted copy; `(accepted_version_id, feed_id)` references `feed_versions (id, feed_id)` |
| `created_at` | `timestamptz` | |

### `media` and `item_revision_media`

The media files notablia has copied ([Media](./media.md)), each stored once, and which item revisions use them.
The files themselves are in the media bucket under `media/<sha256>`.

| Column | Type | Notes |
| --- | --- | --- |
| `media.sha256` | `text` | Primary key, 64 lowercase hex digits |
| `media.type` | `text` | The recognized type, such as `image/webp` or `audio/mpeg` (MEDIA-3) |
| `media.bytes` | `integer` | The file's size |
| `media.stored_at` | `timestamptz` | |
| `item_revision_media.revision` | `text` | References `item_revisions`; primary key together with `sha256` |
| `item_revision_media.sha256` | `text` | The file the revision uses; not a reference, since the file arrives after the revision (MEDIA-6) |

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

A user's learning events ([Sync](./sync.md)): every rating (SCH-15) and every feedback on a quote (RES-6), from every device.

| Column | Type | Notes |
| --- | --- | --- |
| `owner_id` | `text` | The user; primary key together with `number`. Deleted with the user |
| `number` | `bigint` | 1, 2, 3, … per user, in the order the backend stored the events (SYNC-3) |
| `id` | `uuid` | The event's ID from the device (UUIDv7); unique per user (SYNC-2) |
| `kind` | `text` | `review` or `resurface` |
| `skill_id` | `text` | The skill (SCH-15) or quote (RES-6) |
| `revision` | `text` | The item's revision when it was answered |
| `rating` | `smallint` | 1 to 4 for a review (Again to Easy); empty for a feedback |
| `feedback` | `text` | `less`, `fine` or `more` for a feedback; empty for a review |
| `shown_at` | `timestamptz` | When the card or quote was shown, by the device's clock (SYNC-4) |
| `answered_at` | `timestamptz` | When it was rated or the feedback was given, by the device's clock (SYNC-4) |
| `utc_offset` | `smallint` | The device's offset from UTC then, in minutes east of UTC, −720 to 840 (DEV-13) |
| `stored_at` | `timestamptz` | When the backend stored it |

`save_learning_events(events)` stores up to 500 events of the caller in one transaction and returns their count.
It skips events whose ID the user already has (SYNC-2), refuses the whole request when an event can't be read, and moves times later than now to now (SYNC-4).
It numbers the new events after the user's highest number, in the order they happened, and takes a lock per user first, so two uploads of the same user are stored one after the other (SYNC-3).
Signed-in users execute it. It runs with its owner's rights and writes only the caller's rows (`auth.uid()`), because users have no other write access to the table (DATA-9).
Devices read the table through the Data API, ordered by `number` (SYNC-5); the primary key serves that order.

### `source_previews`

One row per preview a user asked for, so the source function can limit them (SRC-5).
Rows older than an hour are deleted with the user's next preview.

| Column | Type | Notes |
| --- | --- | --- |
| `id` | `bigint` | Primary key, generated |
| `owner_id` | `text` | The user who asked; deleted with the user |
| `requested_at` | `timestamptz` | |

## Functions

The source function calls three database functions, so that what belongs together is written in one transaction.

| Function | Does |
| --- | --- |
| `store_feed_version(...)` | Stores a feed's URL, and, if its content hash is new for the current reader, the version, its item revisions and its items, in one transaction. Marks the version as read now. Returns the feed's and the version's IDs. Two previews of the same new version at once store it once. |
| `record_source_preview(owner, limit)` | Deletes the user's previews older than an hour, and records a new one unless the user already has `limit`. Returns whether it recorded one. A user's calls run one after another, so parallel previews can't pass the limit. |
| `delete_unused_feed_data()` | Deletes the versions, feeds and item revisions that DATA-7 no longer keeps. The source function calls it with every preview; from M6, the update check calls it too. |

Only `service_role` can execute them.

## Rules

| ID | Rule |
| --- | --- |
| DATA-1 | Only `service_role`, used by the source function, writes `feeds`, `feed_versions`, `item_revisions`, `feed_version_items`, `media`, `item_revision_media` and `media_copies`, and reads or writes `source_previews`. Only `service_role` executes the database functions of the source function (see [Functions](#functions)). |
| DATA-2 | A user reads a feed, its versions and their items only while subscribed to that feed. |
| DATA-3 | A user reads and inserts only their own subscriptions, and only with `owner_id` set to themselves. A subscription's accepted version belongs to its feed. |
| DATA-4 | `anon` can read and write none of these tables. |
| DATA-8 | A user reads and writes only their own settings, and writes them only through `save_settings`. |
| DATA-9 | A user reads only their own learning events, and writes them only through `save_learning_events`. No one changes or deletes an event, except by deleting the user. |
| DATA-5 | A version is identified by its feed, its content hash and its reader: `READER` of `@notablia/feed`, a number that goes up whenever the backend learns a new kind or policy. A feed read by a newer reader becomes a new version, even when its file hasn't changed. |
| DATA-6 | An item revision is stored only after the backend recomputed it from the item's content (FEED-6). Items the backend can't learn yet are not stored at all. |
| DATA-7 | A version is kept while a subscription accepts it, and for a day after a preview or an update check last read it. Other versions are deleted with their items. A feed is deleted once no subscription uses it and none of its versions is kept, an item revision once no version uses it, and a media file with its object in the bucket once no item revision uses it (MEDIA-8). From M5, a revision that a review event names is kept too. |

**Why DATA-5:** items that can't be learned yet (FEED-5) count toward the content hash but aren't stored.
Without the reader, reading the same file after the backend learns their kind would find the old version, and those items would never arrive.
With it, they reach subscribers as new items of a new version, through the usual content update (M6).
So the update check of M6 reads a feed again, whatever its ETag says, when its newest version has an older reader.

**Why DATA-6:** `item_revisions` is shared by every feed, and the first write of a revision wins.
A revision stored without being checked would let one feed decide what another feed's item says.

**Why DATA-7:** a preview stores whatever an address serves, before anyone decides to add it ([Sources](./sources.md)).
Without cleanup, one account could store 30 versions of up to 5 MB an hour for good, for example from a feed that changes on every read, and a full database stops the service for everyone.
With it, what an account leaves behind is bounded by a day of previews, and every version a user learns from stays.
The day lets a user add a version they previewed, even after the feed changed.
Few versions also keep DATA-2's policies cheap: they look at every version of a subscribed feed.
When an account is deleted (M12), its subscriptions go with it, and DATA-7 removes what nobody else uses.

## Public feeds and private sources

Every feed in these tables is public: anyone who enters its URL gets the same content.
That is why DATA-3 lets a user subscribe to any feed whose ID they know; an ID is no secret.
Private sources (M11) can't work that way: their feeds get an owner, and only the owner can subscribe to them.
The same holds for hosted sources (M11), whose items an agent writes through notablia's MCP server: notablia keeps their feed itself, and each change becomes a new version the owner accepts like any other update.
This page gets those rules with M11.

Updating and deleting subscriptions comes with M6 (accepting updates, pausing and removing sources).

## How the rules are checked

- `apps/web/e2e/data/sources-access.spec.ts` runs against the local stack's Data API as `service_role`, as two users and signed out, and checks that each one reads and writes exactly what DATA-1 to DATA-4 allow. SQL can't stand in for a user: it bypasses row-level security.
- The Data API answers every refused write with `WRITE_CONFLICT`, whatever the constraint or policy, so the tests pair each refused write with one that succeeds.
- `aws amplifygen3 local db lint` reports no table without row-level security and no unindexed foreign key.
- End-to-end tests against the local stack call the database functions as `service_role`: the same file read by a newer reader makes a new version (DATA-5), and versions, feeds and item revisions are deleted exactly when DATA-7 no longer keeps them.
- Unit tests in `packages/sources` check that only items whose revision was recomputed reach the store (DATA-6).
- End-to-end tests against the local stack check that a user reads only their own learning events and can't write, change or delete them except through `save_learning_events` (DATA-9), with the rules of [Sync](./sync.md).

## Not chosen

| Option | Why not |
| --- | --- |
| Copying a feed's items per user | The same feed would be stored once per subscriber, and M6's comparison would have to run once per copy. |
| Storing the items as one JSON document per version | Revisions shared between versions would be stored again with every version, and M6 compares item by item. |
| Storing items that can't be learned yet as they are, and checking them once their kind is learned | Every new kind would need a backfill over all stored versions, and the backend would keep content nobody checked. |
| Keeping every version for good | Previews would let any account fill the database, and DATA-2's policies would slow down with every version. |
| Storing a feed only when the user selects **Add** | The feed would be fetched twice or held somewhere between preview and Add. The cleanup reaches the same with one path. |
