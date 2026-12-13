---
type: Explanation
title: Feed format
description: The learn.json format a source publishes, its license and credits, how notablia checks it, how item revisions are computed, the published schema, and the sample feed.
status: draft
tags: [architecture, feed, json-schema, revisions]
---

# Feed format

A feed is one JSON file, usually called `learn.json`, that holds every learning item of one source.
It is the contract between sources and notablia: a source can be built any way it likes, as long as its feed passes the checks on this page.
The backend only accepts valid feeds and never parses Markdown (see [Vision](../vision.md)).

The schema and the checks live in the package `@notablia/feed` (`packages/feed/`), plain TypeScript with no AWS code.
The backend's source function, the app and, later, the Astro integration, the `learn` CLI and the MCP server for hosted sources all use it.

## Format 1

An item is made of shared fields and the content of its kind ([Item kinds](./item-kinds.md)).
Format 1 learns two kinds so far: the **concept**, with the policy **memorize** or **reference**, and the **quote**, with the policy **resurface**.
Later milestones add kinds, policies and fields to format 1 without changing what is already there (KIND-6): M4b reference items, M7b lessons, M10 vocabulary, M11 lists, comparisons, commands, images and podcast clips.

```json
{
  "format": 1,
  "source": {
    "title": "How notablia works",
    "author": "notablia",
    "homepage": "https://docs.notablia.dev/",
    "language": "en",
    "description": "Spaced repetition, sources, ratings and sessions: how notablia works, in short items.",
    "license": "CC-BY-4.0"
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
| `source.description` | no | What the source is about, in one sentence, shown in the preview, on the source screen and in the catalog of [common feeds](./common-feeds.md). Plain text, at most 200 characters. |
| `source.license` | no | The license of the source's content, such as `CC-BY-4.0` (FEED-14). |
| `source.credits` | no | The works the source is based on, at most 20 (FEED-15). Each has a `title` (required), an `author`, an `https` `url` and a `license`, the texts plain and at most 200 characters. |
| `items[].id` | yes | The item's stable ID, unique within the feed. |
| `items[].kind` | yes | The item's kind (see [Kinds](#kinds)). |
| `items[].policy` | yes | The item's policy, one its kind allows. |
| `items[].url` | no | An `https` address of the page the item comes from, for the "Open in source" link. |
| `items[].revision` | yes | The item's revision (FEED-6). |
| `items[].x-…` | no | Anything the source wants to keep with the item. notablia ignores it. |

Every other field of an item belongs to its kind.
The order of `items` is the order in which new items are learned (SCH-6).

## Kinds

Each kind's fields are defined in its module in `@notablia/feed` (KIND-2) and listed here.
A field that holds an image or a sound holds a media object ([Media](./media.md#the-media-object)).

### Concept

| Field | Required | Meaning |
| --- | --- | --- |
| `term` | yes | The concept's name, the front of its flip card. Plain text, at most 200 characters. |
| `body` | yes | The explanation, the back of its flip card. Markdown, at most 10,000 characters. |

Policies: `memorize`, or `reference` for a cheat sheet that is only looked up ([Search](./search.md)). A reference concept's `term` names the sheet and its `body` usually holds a table or a list.

### Quote

A quote from a book or a podcast, which resurfaces now and then ([Scheduling](./scheduling.md#resurfacing)).

```json
{
  "id": "principles/overlook",
  "kind": "quote",
  "policy": "resurface",
  "text": "As the art of reading (after a certain stage in one's education) is the art of skipping, so the art of being wise is the art of knowing what to overlook.",
  "work": {
    "type": "book",
    "title": "The Principles of Psychology",
    "author": "William James"
  },
  "note": "Deciding what *not* to keep is half of note-taking.",
  "revision": "sha256:…"
}
```

| Field | Required | Meaning |
| --- | --- | --- |
| `text` | yes | The quote. Markdown, at most 2,000 characters. |
| `work.type` | yes | `book` or `podcast` |
| `work.title` | yes | The book's title, or the podcast episode's title. Plain text, at most 200 characters. |
| `work.author` | no | The book's author, or the podcast's name. Plain text, at most 200 characters. |
| `note` | no | The author's own thought about the quote. Markdown, at most 2,000 characters. |

Policies: `resurface`.
Its revision covers `kind`, `text`, `work.type`, `work.title`, `work.author` and `note`: the text fields normalized like `body`, the others like `term`, a missing field as an empty string.

M11 adds what the other quote exercises need, such as the key phrase and the podcast clip, as optional fields.

## Rules

| ID | Rule |
| --- | --- |
| FEED-1 | A feed is a JSON object that passes the JSON Schema of its `format`. The schema allows no fields it doesn't define, except fields whose names start with `x-`, which notablia ignores. |
| FEED-2 | An item ID is 1 to 128 characters from `a-z`, `0-9`, `-`, `_`, `.` and `/`, and starts with a letter or digit. No two items of a feed share an ID. |
| FEED-3 | A feed is at most 5 MB and holds at most 10,000 items. |
| FEED-4 | A feed whose `format` is higher than the backend knows is refused as "newer format", not checked against an older schema. |
| FEED-5 | An item whose `kind` or `policy` notablia doesn't know yet is part of the feed's version but left out of learning: the backend doesn't store it until it learns that kind or policy ([Data model](./data-model.md), DATA-5). The preview counts such items. All other errors refuse the whole feed. |
| FEED-6 | An item's `revision` is `sha256:` followed by 64 lowercase hex digits: the SHA-256 of its normalized learning content (see [Revisions](#revisions)). For items notablia can learn, the backend recomputes it, and a feed with a wrong revision is refused. Items left out of learning (FEED-5) need only the form. |
| FEED-7 | `source.homepage` and `items[].url` use `https`. Links inside a body are not checked; the app shows a link that doesn't use `https` as plain text (FEED-10). |
| FEED-11 | Media objects follow [Media](./media.md) (MEDIA-1 to MEDIA-5). Their files are not part of the feed and don't count towards FEED-3. |
| FEED-14 | `source.license` and `source.credits[].license` are identifiers from the [SPDX License List](https://spdx.org/licenses/), written as the list writes them, such as `CC-BY-SA-4.0`. `@notablia/feed` ships the list. The app links the source's license to its page, `https://spdx.org/licenses/<id>.html`. |
| FEED-15 | `source.credits` holds at most 20 works. Each has a `title`, and can have an `author`, a `url` that uses `https`, and a `license` (FEED-14). |

**Why license fields:** a source based on someone else's work must credit it and state its own license.
The OWASP Top 10, for example, may be adapted only with credit and under the same license, CC BY-SA 4.0.
With the fields in the feed, the credit travels with it: the app shows both in the preview and on the source screen ([Sources](./sources.md)).

### Markdown in a body

A body is Markdown, of which the app renders a safe subset with notablia's own styles.

| ID | Rule |
| --- | --- |
| FEED-8 | The app renders paragraphs, line breaks, emphasis, strong emphasis, inline code, code blocks, bulleted and numbered lists, block quotes, links and tables (GitHub Flavored Markdown's pipe tables, with their column alignment). A table is at most as wide as its card: its cells wrap, like a code block, instead of scrolling. |
| FEED-9 | Anything else, such as raw HTML, images and headings, is shown as its plain text. Nothing in a body can run scripts, load resources or style the page. |
| FEED-10 | Links in a body open in a new tab. A link that doesn't use `https` is shown as plain text. |

**Why tables:** a cheat sheet is mostly a table ([Item kinds](./item-kinds.md#policies)). A table is still only text in cells, laid out by the app.

**Why Markdown, not HTML:** the app decides how everything looks, and a feed can't inject markup.
Sanitizing HTML would be a security rule that has to be right every time.
Images and sounds are media fields of their kind ([Media](./media.md)), not Markdown.
The app turns a body into React elements itself and never inserts a body, or anything made from it, as HTML.
It decides whether a link uses `https` by parsing the address, not by matching its text.

## Revisions

A revision is a fingerprint of the content an item is tested on.
It changes when that content changes meaningfully, and not when it is only reformatted (see [Content updates and reconciliation](../vision.md#content-updates-and-reconciliation)).

Each kind names the fields that make up its revision (KIND-2).
For a concept, the learning content is its `kind`, `term` and `body`, normalized like this:

1. Unicode NFC, and line endings as `\n`.
2. In `term`: runs of whitespace become one space, and leading and trailing whitespace is removed.
3. In `body`: leading and trailing blank lines are removed, three or more line breaks become two, and each line loses its trailing whitespace. Outside fenced code blocks (lines between two fences of three or more backticks or tildes) and inline code (text between matching runs of backticks on one line), runs of spaces and tabs after a line's indentation become one space. Indentation stays, because it nests lists and marks code.
4. The JSON of `[kind, term, body]`, as `JSON.stringify` writes it, is hashed with SHA-256.

Other kinds follow the same pattern: text fields normalized like `term` or `body`, and the JSON of `kind` and the fields in the kind's order hashed.
A media object takes part as its `sha256` and, for an image, its `alt` (MEDIA-5).

Re-wrapping a paragraph changes its line breaks, and so its revision. The backend doesn't parse Markdown, so it can't tell a soft line break from a meaningful one.

`@notablia/feed` exports `revision(item)`.
A source's build computes revisions with it, and the backend recomputes them to check FEED-6.
`policy`, `url`, `x-` fields and the `src` of media are not part of the revision: changing them doesn't count as a new revision.

## Versions and the content hash

Each time the backend reads a feed, it computes the SHA-256 of its `format`, its `source` fields, and each item's ID, kind, policy, revision and URL, in feed order.
Two reads with the same hash are the same version.
Whitespace and key order in the file don't matter.

What the backend stores of a version depends on what it can learn, so a version is the content hash together with the reader that read it ([Data model](./data-model.md), DATA-5).
Reading the same file with a newer reader, one that learns kinds or policies the old one skipped, makes a new version.

## The published schema

| ID | Rule |
| --- | --- |
| FEED-12 | The JSON Schema of format 1 is generated from the kind modules (KIND-2), with a description of every field, and published at `https://docs.notablia.dev/schema/feed-1.json`. Its `$id` is that address. |
| FEED-13 | The published schema and the one the backend checks with are the same file. A test fails when `docs/schema/feed-1.json` differs from the one `@notablia/feed` generates. |

**Why publish it:** source authors, editors and agents can check a feed and read what each field means without notablia's code.
An agent that writes items, whether in a git repository with a skill, such as the [`write-feed` skill](./common-feeds.md#writing-common-feeds), or through notablia's MCP server (M7c), reads the same descriptions.
`pnpm --filter @notablia/feed schema` writes the file into `docs/schema/`; the docs site serves it as it is (DOCS-7).

## The sample feed

The sample feed teaches how notablia works: spaced repetition, FSRS, sources, items, revisions, ratings, policies and sessions, in about 12 concepts, and adds a few book quotes about learning and memory from works in the public domain, so a new user meets quotes too.
Three reference concepts hold tables to look up: **The four ratings at a glance**, **Learning policies compared** and **Feed item fields**, so Search has something to find from the first source on.

- It is the first [common feed](./common-feeds.md): it lives in the docs bundle as `docs/feeds/how-notablia-works/learn.json`, and the docs site publishes it at `https://docs.notablia.dev/feeds/how-notablia-works/learn.json` (CF-1, DOCS-7).
- It is written with the `write-feed` skill, like every common feed. `pnpm --filter @notablia/feed revisions docs/feeds/how-notablia-works/learn.json` fills in the revisions.
- Its items link to the docs pages that explain them.
- A test checks it against the schema and its revisions, so a broken sample feed fails CI.

**Why on the docs site:** adding the sample feed goes through exactly the same path as any other URL, and source authors can read a real example.

## How the rules are checked

- Unit tests in `packages/feed` check the schema with valid and invalid feeds (FEED-1 to FEED-5, FEED-7, FEED-11, FEED-14, FEED-15) and the revisions, including that reformatting keeps a revision, code keeps its whitespace and a changed word doesn't keep it (FEED-6).
- A unit test in `packages/feed` generates the schema and compares it with `docs/schema/feed-1.json` (FEED-12, FEED-13).
- Unit tests of the app's Markdown renderer check what it renders and that HTML, images and `javascript:` links come out as plain text, including schemes disguised with capitals, whitespace or character references, such as `JavaScript:` and `java&#9;script:` (FEED-8 to FEED-10).
- A test in `apps/docs` checks the sample feed.

## Not chosen

| Option | Why not |
| --- | --- |
| HTML bodies, rendered by the source's build | Sanitizing becomes a security rule, and the look would depend on the source. |
| The backend computes revisions on its own | Then a source's CI couldn't compare versions with the same code before publishing. |
| The sample feed bundled with the app | It wouldn't go through the add-by-URL path, and every change would need an app release. |
