---
type: Explanation
title: Item kinds
description: How an item is made of shared fields and the content of its kind, how each kind is defined once for the whole of notablia, and what adding a kind takes.
status: draft
tags: [architecture, feed, items, kinds]
---

# Item kinds

Every item has a kind, and its kind decides what the item holds, what its revision covers, which media it can carry and which exercises it gets ([Vision](../vision.md#exercises)).
notablia gains kinds milestone by milestone, and new ones keep coming: a new kind of note, a new way to practise.
So a kind is defined in one place, and every part of notablia reads it from there.

The feed that carries items is described in [Feed format](./feed-format.md), the pictures and sounds they carry in [Media](./media.md).

## An item

An item is made of shared fields and the content of its kind.

| Part | Fields | Defined by |
| --- | --- | --- |
| Shared fields | `id`, `kind`, `policy`, `url`, `revision`, and any `x-` fields | [Feed format](./feed-format.md) |
| Content | Everything else, such as a concept's `term` and `body` | The item's kind |

```json
{
  "id": "spaced-repetition",
  "kind": "concept",
  "policy": "memorize",
  "url": "https://docs.notablia.dev/guide/getting-started/what-is-notablia/",
  "revision": "sha256:4c1f…",
  "term": "Spaced repetition",
  "body": "Reviewing something **just before you would forget it**, …"
}
```

## Kinds

| Kind | One item is | Policies | Skills | Milestone |
| --- | --- | --- | --- | --- |
| `concept` | A term and its explanation, such as a `##` section of a notes page, or a cheat sheet | memorize, reference | `recall` | M3; reference from M4b |
| `quote` | A quote from a book or a podcast | resurface | `resurface` | M4a |
| `lesson` | A lesson of a course: text, with exercises of other items of the same feed along the way | study | `study` | M7b |
| `vocab` | A word or phrase with its translation ([Vocabulary](./vocabulary.md)) | memorize | `understand`, `produce` | M10a |
| `command` | A command and what it does ([Exercises](./exercises.md)) | memorize, reference | `recall` | M11b |
| `list` | Entries in an order, or with a detail each | memorize, reference | `recall` | M11b |
| `comparison` | Two or three things, with statements that are true for one of them | memorize, reference | `recall` | M11b |
| `diagram` | Boxes and the arrows between them ([Diagrams](./diagrams.md)) | memorize, reference | `recall` | M11c |

A kind's content fields are listed in [Feed format](./feed-format.md#kinds) once its milestone is worked out.

## Policies

| Policy | Means | Milestone |
| --- | --- | --- |
| `memorize` | Scheduled with FSRS until recalled ([Scheduling](./scheduling.md)) | M3 |
| `resurface` | Comes back now and then, without right or wrong ([Resurfacing](./scheduling.md#resurfacing)) | M4a |
| `reference` | Never scheduled; found by [Search](./search.md) and in the list of its source ([Sources](./sources.md#the-list-of-items)) | M4b |
| `study` | Worked through once, in the course's order; the items a lesson practises wait for it ([Courses and lessons](./courses.md)) | M7b |

"Off" is not a policy in a feed: content that isn't learning material is simply not in it ([Vision](../vision.md#learning-policies)).

A policy has no skills of its own: `reference` gives an item no skill, so it never gets a card or an event.
A lesson's skill `study` has no card either: finishing the lesson records a study event (CRS-9).
Every item the app learns is found by [Search](./search.md), whatever its policy.

## The kind definition

Each kind is one module in `@notablia/feed`, under `packages/feed/src/kinds/`.
It defines:

- **the schema of its content:** the JSON Schema of the kind's fields, with a description of each field written for source authors and agents
- **its policies:** the policies an item of the kind may have
- **its revision:** which fields make up the revision and how each is normalized ([Revisions](./feed-format.md#revisions))
- **its media fields:** which fields hold media, those of a lesson's steps included, and whether each is an image or a sound ([Media](./media.md))
- **its skills:** the names of the skills an item of the kind is learned through
- **its tested fields:** the fields a learner recalls or reads, which decide whether a change is a big change ([Content updates](./content-updates.md))
- **its TypeScript types**, for everything that reads the kind

The app adds what only the app needs, in one folder per kind under `apps/web/src/kinds/`: the exercises of each skill, how the kind is shown on a card and as a search result, its name and searchable text ([Search](./search.md#what-is-searched)), and their stories in the catalogue ([Design system](./design-system.md)).

## Rules

| ID | Rule |
| --- | --- |
| KIND-1 | An item is its shared fields plus the content of its kind. Only the kind defines content fields, and no kind defines a field with the name of a shared field. |
| KIND-2 | A kind is defined once, in its module in `@notablia/feed`. The feed's JSON Schema, the feed check, the revision, the backend's store and the [published schema](./feed-format.md#the-published-schema) are built from these modules. No other place lists a kind's fields. |
| KIND-3 | The backend stores an item's content as one JSON value: exactly the fields its revision covers ([Data model](./data-model.md)). Adding a kind adds no table and no column. |
| KIND-4 | The device stores an item's content as one object ([Device data](./device-data.md)). Adding a kind needs no new version of the local database. |
| KIND-5 | The app learns an item only if it knows the item's kind and policy. Items the backend stores but the running app doesn't know yet, because the app hasn't updated, stay on the device and are left out of sessions until it has. |
| KIND-6 | A new kind, a new policy, or a new optional field of a kind is an addition to format 1. Removing a field, making an optional field required, or changing what a field means needs a new format (FEED-4). |
| KIND-7 | A skill's ID is `<feed ID>/<item ID>/<skill>`, with the skill's name from the kind. A skill name never changes once a kind is released, since progress belongs to it ([Scheduling](./scheduling.md#skills-and-cards)). |
| KIND-8 | An item is scheduled by the policy of the version the user accepted. When a new version changes an item's policy, its skills' cards and events stay: an item that becomes `reference` leaves sessions and the counts in **Your cards**, and one that becomes `memorize` again goes on from its card as it was. |
| KIND-9 | The fields a content update compares are the kind's content fields, in the order the kind defines them. The kind names its tested fields among them: for a concept, `term` and `body`. A kind with a skill has at least one tested field. |

**Why KIND-2:** with one definition, the backend, the app, the source tooling and agents can't disagree about what a kind holds.
The descriptions in the published schema are what an agent reads before it writes items ([Vision](../vision.md#authoring-you-type-agents-wire)), so they are kept with the fields they describe.

**Why KIND-8:** progress belongs to the skill, not to the policy (KIND-7), so an author who moves a cheat sheet between memorize and reference loses nobody's history.

**Why KIND-5:** the backend learns a new kind with a new deployment, while an installed app updates only at its next start (APP-7).
In between, the app must neither fail on the new items nor drop them: they are learned as soon as the app knows how.

## Adding a kind

A new kind is added within a milestone, docs first ([Documentation](../development/documentation.md)):

1. **Docs:** the guide pages for readers and authors, the kind's fields in [Feed format](./feed-format.md#kinds), and its skills and exercises in the architecture page that schedules them.
2. **`@notablia/feed`:** the kind's module. `READER` goes up, so feeds are read again and their items of the new kind reach subscribers (DATA-5). The published schema is generated again.
3. **The app:** the kind's folder in `apps/web/src/kinds/`, with stories for every exercise.
4. **The sample feed:** an item of the new kind, if it helps people understand notablia.
5. **Tests:** valid and invalid items of the kind, its revision, and an end-to-end test that learns one.

The [MCP server](./mcp-server.md) offers every kind from its module (`get_writing_guide`) and needs no change of its own.

## How the rules are checked

- Unit tests in `packages/feed` check that the feed schema, the published schema and the kind modules agree (KIND-2), and that a new kind, policy or optional field leaves existing feeds valid (KIND-6).
- Unit tests of the app check that items of an unknown kind stay on the device and are left out of sessions (KIND-5), and that an item whose policy changes keeps its card and leaves or rejoins sessions and the counts in **Your cards** (KIND-8).

## Not chosen

| Option | Why not |
| --- | --- |
| One column per field in the backend and on the device | Every new kind would need a migration and a new version of the local database. |
| A new feed format for each new kind | Every source and every app would have to move to it, while a new kind only adds. |
| Sources describing their own exercises | Exercises are generated from the kind, never written one by one ([Vision](../vision.md#exercises)). |
