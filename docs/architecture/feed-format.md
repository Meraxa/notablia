---
type: Explanation
title: Feed format
description: The learn.json format a source publishes, how notablia checks it, how item revisions are computed, and the sample feed.
status: draft
tags: [architecture, feed, json-schema, revisions]
---

# Feed format

A feed is one JSON file, usually called `learn.json`, that holds every learning item of one source.
It is the contract between sources and notablia: a source can be built any way it likes, as long as its feed passes the checks on this page.
The backend only accepts valid feeds and never parses Markdown (see [Vision](../vision.md)).

The schema and the checks live in the package `@notablia/feed` (`packages/feed/`), plain TypeScript with no AWS code.
The backend's source function, the app and, later, the Astro integration and the `learn` CLI all use it.

## Format 1

Format 1 knows one kind of item, the **concept**, with the policy **memorize**.
Later milestones add kinds and policies to format 1 (M4 quotes and reference items, M8 vocabulary, M9 lists, comparisons, commands and media).

```json
{
  "format": 1,
  "source": {
    "title": "How notablia works",
    "author": "notablia",
    "homepage": "https://docs.notablia.dev/",
    "language": "en"
  },
  "items": [
    {
      "id": "spaced-repetition",
      "kind": "concept",
      "policy": "memorize",
      "term": "Spaced repetition",
      "body": "Reviewing something **just before you would forget it**, at intervals that grow each time you remember it.",
      "url": "https://docs.notablia.dev/guide/getting-started/what-is-notablia/",
      "revision": "sha256:4c1f…"
    }
  ]
}
```

| Field | Required | Meaning |
| --- | --- | --- |
| `format` | yes | The format's major version, `1`. |
| `source.title` | yes | The source's name, shown in the app. At most 100 characters. |
| `source.author` | no | Who writes the source. At most 100 characters. |
| `source.homepage` | no | An `https` address where people can read the source. |
| `source.language` | yes | The language of the items, as a BCP 47 tag such as `en` or `de`. |
| `items[].id` | yes | The item's stable ID, unique within the feed. |
| `items[].kind` | yes | `concept` |
| `items[].policy` | yes | `memorize` |
| `items[].term` | yes | The concept's name, the front of its flip card. Plain text, at most 200 characters. |
| `items[].body` | yes | The explanation, the back of its flip card. Markdown, at most 10,000 characters. |
| `items[].url` | no | An `https` address of the page the item comes from, for the "Open in source" link. |
| `items[].revision` | yes | The item's revision (FEED-6). |

The order of `items` is the order in which new items are learned (SCH-6).

## Rules

| ID | Rule |
| --- | --- |
| FEED-1 | A feed is a JSON object that passes the JSON Schema of its `format`. The schema allows no fields it doesn't define, except fields whose names start with `x-`, which notablia ignores. |
| FEED-2 | An item ID is 1 to 128 characters from `a-z`, `0-9`, `-`, `_`, `.` and `/`, and starts with a letter or digit. No two items of a feed share an ID. |
| FEED-3 | A feed is at most 5 MB and holds at most 10,000 items. |
| FEED-4 | A feed whose `format` is higher than the backend knows is refused as "newer format", not checked against an older schema. |
| FEED-5 | An item whose `kind` or `policy` notablia doesn't know yet is kept in the feed's version but left out of learning. The preview counts such items. All other errors refuse the whole feed. |
| FEED-6 | An item's `revision` is `sha256:` followed by the lowercase hex SHA-256 of its normalized learning content (see [Revisions](#revisions)). A feed with a wrong revision is refused. |
| FEED-7 | Links in `source.homepage`, `items[].url` and in Markdown use `https`. |

### Markdown in a body

A body is Markdown, of which the app renders a safe subset with notablia's own styles.

| ID | Rule |
| --- | --- |
| FEED-8 | The app renders paragraphs, line breaks, emphasis, strong emphasis, inline code, code blocks, bulleted and numbered lists, block quotes and links. |
| FEED-9 | Anything else, such as raw HTML, images, headings and tables, is shown as its plain text. Nothing in a body can run scripts, load resources or style the page. |
| FEED-10 | Links in a body open in a new tab. A link that doesn't use `https` is shown as plain text. |

**Why Markdown, not HTML:** the app decides how everything looks, and a feed can't inject markup.
Sanitizing HTML would be a security rule that has to be right every time.
Images and diagrams come with M9 as fields of their own, not as Markdown.

## Revisions

A revision is a fingerprint of the content an item is tested on.
It changes when that content changes meaningfully, and not when it is only reformatted (see [Content updates and reconciliation](../vision.md#content-updates-and-reconciliation)).

For a concept, the learning content is its `kind`, `term` and `body`, normalized like this:

1. Unicode NFC, and line endings as `\n`.
2. In `term`: runs of whitespace become one space, and leading and trailing whitespace is removed.
3. In `body`, outside code: runs of spaces and tabs become one space, three or more line breaks become two, and each line loses trailing whitespace. Code blocks and inline code keep their whitespace.
4. The JSON of `[kind, term, body]`, without spaces, is hashed with SHA-256.

`@notablia/feed` exports `revision(item)`.
A source's build computes revisions with it, and the backend recomputes them to check FEED-6.
`policy`, `url` and `x-` fields are not part of the revision: changing them doesn't count as a new revision.

## Versions and the content hash

Each time the backend reads a feed, it computes the SHA-256 of the list of item IDs and revisions, in feed order, together with the `source` fields.
Two reads with the same hash are the same version.
Whitespace and key order in the file don't matter.

## The sample feed

The sample feed teaches how notablia works: spaced repetition, FSRS, sources, items, revisions, ratings, policies and sessions, in about 12 concepts.

- It is published at `https://docs.notablia.dev/sample/learn.json`, from `apps/docs/public/sample/learn.json`.
- It is written by hand until the Astro integration exists (M7). `pnpm --filter @notablia/feed revisions <file>` fills in the revisions.
- Its items link to the docs pages that explain them.
- A test checks it against the schema and its revisions, so a broken sample feed fails CI.

**Why on the docs site:** adding the sample feed goes through exactly the same path as any other URL, and source authors can read a real example.

## How the rules are checked

- Unit tests in `packages/feed` check the schema with valid and invalid feeds (FEED-1 to FEED-5, FEED-7) and the revisions, including that reformatting keeps a revision and a changed word doesn't (FEED-6).
- Unit tests of the app's Markdown renderer check what it renders and that HTML, images and `javascript:` links come out as plain text (FEED-8 to FEED-10).
- A test in `apps/docs` checks the sample feed.

## Not chosen

| Option | Why not |
| --- | --- |
| HTML bodies, rendered by the source's build | Sanitizing becomes a security rule, and the look would depend on the source. |
| The backend computes revisions on its own | Then a source's CI couldn't compare versions with the same code before publishing. |
| The sample feed bundled with the app | It wouldn't go through the add-by-URL path, and every change would need an app release. |
