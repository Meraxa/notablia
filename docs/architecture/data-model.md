---
type: Explanation
title: Data model
description: The PostgreSQL tables behind sources and subscriptions, and who can read and write them.
status: draft
tags: [architecture, postgres, data-model, row-level-security]
---

# Data model

The backend stores what a user's devices need to agree on: which sources the user has, and which version of each the user accepted.
Scheduling runs on the device ([Technology stack](./stack.md)), and review events stay on the device until milestone M5 ([Device data](./device-data.md)).

The tables are created together in one migration in `apps/web/migrations/`, each followed by its grants, row-level security and policies: the shared tables' policies read `subscriptions`, and `subscriptions` references `feeds` and `feed_versions`, so no order of separate files would work.
`service_role` gets every privilege on new tables through the platform's default privileges and bypasses row-level security, so the migration grants only `authenticated`.

```mermaid
erDiagram
    feeds ||--o{ feed_versions : "is read as"
    feed_versions ||--o{ feed_version_items : contains
    item_revisions ||--o{ feed_version_items : "is used by"
    feeds ||--o{ subscriptions : "is subscribed by"
    feed_versions ||--o{ subscriptions : "is accepted by"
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
| `content_hash` | `text` | Unique together with `feed_id` |
| `format` | `integer` | The feed's `format` |
| `title`, `author`, `homepage`, `language` | `text` | From `source`; `author` and `homepage` can be null |
| `item_count` | `integer` | Items that can be learned |
| `skipped_count` | `integer` | Items left out of learning (FEED-5) |
| `fetched_at` | `timestamptz` | When the version was first read |

`(id, feed_id)` is unique too, so a subscription can reference both.

### `item_revisions`

The content of each revision, stored once however many feeds and versions use it.

| Column | Type | Notes |
| --- | --- | --- |
| `revision` | `text` | Primary key, `sha256:…` (FEED-6) |
| `kind` | `text` | `concept` |
| `content` | `jsonb` | The learning content: for a concept `{ term, body }` |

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

Items left out of learning (FEED-5) are not stored here.

### `subscriptions`

A user's sources.

| Column | Type | Notes |
| --- | --- | --- |
| `id` | `uuid` | Primary key |
| `owner_id` | `text` | The user, `auth.uid()` by default |
| `feed_id` | `uuid` | References `feeds`; unique together with `owner_id` (SRC-7) |
| `accepted_version_id` | `uuid` | The accepted copy; `(accepted_version_id, feed_id)` references `feed_versions (id, feed_id)` |
| `created_at` | `timestamptz` | |

### `source_previews`

One row per preview a user asked for, so the source function can limit them (SRC-5).
Rows older than an hour are deleted with the user's next preview.

| Column | Type | Notes |
| --- | --- | --- |
| `id` | `bigint` | Primary key, generated |
| `owner_id` | `text` | The user who asked; deleted with the user |
| `requested_at` | `timestamptz` | |

## Functions

The source function calls two database functions, so that what belongs together is written in one transaction.

| Function | Does |
| --- | --- |
| `store_feed_version(...)` | Stores a feed's URL, and, if its content hash is new, the version, its item revisions and its items, in one transaction. Returns the feed's and the version's IDs. Two previews of the same new version at once store it once. |
| `record_source_preview(owner, limit)` | Deletes the user's previews older than an hour, and records a new one unless the user already has `limit`. Returns whether it recorded one. A user's calls run one after another, so parallel previews can't pass the limit. |

Only `service_role` can execute them.

## Rules

| ID | Rule |
| --- | --- |
| DATA-1 | Only `service_role`, used by the source function, writes `feeds`, `feed_versions`, `item_revisions` and `feed_version_items`, and reads or writes `source_previews`. Only `service_role` executes the database functions. |
| DATA-2 | A user reads a feed, its versions and their items only while subscribed to that feed. |
| DATA-3 | A user reads and inserts only their own subscriptions, and only with `owner_id` set to themselves. A subscription's accepted version belongs to its feed. |
| DATA-4 | `anon` can read and write none of these tables. |

Updating and deleting subscriptions comes with M6 (accepting updates, pausing and removing sources).
Review events get their table with M5.

## How the rules are checked

- `apps/web/e2e/data/sources-access.spec.ts` runs against the local stack's Data API as `service_role`, as two users and signed out, and checks that each one reads and writes exactly what DATA-1 to DATA-4 allow. SQL can't stand in for a user: it bypasses row-level security.
- The Data API answers every refused write with `WRITE_CONFLICT`, whatever the constraint or policy, so the tests pair each refused write with one that succeeds.
- `aws amplifygen3 local db lint` reports no table without row-level security and no unindexed foreign key.

## Not chosen

| Option | Why not |
| --- | --- |
| Copying a feed's items per user | The same feed would be stored once per subscriber, and M6's comparison would have to run once per copy. |
| Storing the items as one JSON document per version | Revisions shared between versions would be stored again with every version, and M6 compares item by item. |
