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
The backend's source function, with the MCP server for hosted sources, the app and, later, the Astro integration all use it.

## Format 1

An item is made of shared fields and the content of its kind ([Item kinds](./item-kinds.md)).
Format 1 learns eight kinds so far: the **concept**, the **command**, the **list**, the **comparison** and the **diagram**, with the policy **memorize** or **reference**, the **word**, with the policy **memorize**, the **quote**, with the policy **resurface**, and the **lesson** of a course, with the policy **study**.
Later milestones add kinds, policies and fields to format 1 without changing what is already there (KIND-6): M4b reference items, M7b lessons, M10a words, M10b their sounds, M11a pictures, M11b lists, comparisons and commands, M11c diagrams, M11d key phrases and clips of quotes.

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
| `source.language` | yes | The language of the items, as a BCP 47 tag such as `en` or `de`. For a source of words, the language the user learns. |
| `source.description` | no | What the source is about, in one sentence, shown in the preview, in the source's panel and in the catalog of [common feeds](./common-feeds.md). Plain text, at most 200 characters. |
| `source.license` | no | The license of the source's content, such as `CC-BY-4.0` (FEED-14). |
| `source.credits` | no | The works the source is based on, at most 20 (FEED-15). Each has a `title` (required), an `author`, an `https` `url` and a `license`, the texts plain and at most 200 characters. |
| `items[].id` | yes | The item's stable ID, unique within the feed. |
| `items[].kind` | yes | The item's kind (see [Kinds](#kinds)). |
| `items[].policy` | yes | The item's policy, one its kind allows. |
| `items[].url` | no | An `https` address of the page the item comes from, for the "Open in source" link. |
| `items[].revision` | yes | The item's revision (FEED-6). A file added in the app may leave it out (HOST-3). |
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
| `image` | no | A picture that belongs to the explanation: a media object with `alt` ([Media](./media.md#the-media-object)). It shows above the `body`, after the card is turned over (EX-5), so it never gives the answer away. |
| `accept` | no | Other names that count as right when the term is typed (EX-7), at most 10. Plain text, each at most 200 characters. |

Policies: `memorize`, or `reference` for a cheat sheet that is only looked up ([Search](./search.md)). A reference concept's `term` names the sheet and its `body` usually holds a table or a list.

### Word

A word or phrase of a language the user learns, with its translation, learned in both directions ([Vocabulary](./vocabulary.md)).

```json
{
  "id": "kitchen/board-game",
  "kind": "vocab",
  "policy": "memorize",
  "word": "board game",
  "translation": "Brettspiel",
  "language": "en",
  "translationLanguage": "de",
  "accept": ["boardgame"],
  "example": "Do you know this **board game**?",
  "exampleTranslation": "Kennst du dieses **Brettspiel**?",
  "revision": "sha256:…"
}
```

| Field | Required | Meaning |
| --- | --- | --- |
| `word` | yes | The word, phrase or sentence in the language the user learns. Plain text, at most 200 characters. |
| `translation` | yes | Its translation. Plain text, at most 200 characters. |
| `language` | yes | The language of `word` and `example`, as a BCP 47 tag. |
| `translationLanguage` | yes | The language of `translation` and `exampleTranslation`, as a BCP 47 tag. |
| `accept` | no | Other ways to write the word that count as right when it is typed (VOC-10), at most 10. Plain text, each at most 200 characters. |
| `example` | no | A sentence that uses the word. Markdown, at most 1,000 characters. |
| `exampleTranslation` | no | The sentence's translation. Markdown, at most 1,000 characters. |
| `note` | no | Anything worth knowing about the word, such as its grammar. Markdown, at most 2,000 characters. |
| `sound` | no | The word spoken: a media object ([Media](./media.md#the-media-object)). |
| `image` | no | A picture of what the word means: a media object without `alt` (VOC-29). |

Policies: `memorize`.
Its skills are `understand` and `produce` (VOC-1), and its tested fields `word` and `translation` (KIND-9).
Its revision covers `kind` and the fields in the order of the table: `example`, `exampleTranslation` and `note` normalized like `body`, the others like `term`, a missing field as an empty string and a missing `accept` as an empty list.
The `sound` follows only for a word that has one, so words without a sound keep the revision they had before the field existed. The `image` follows the same way (see [Revisions](#revisions)).

**Why the languages are on the word:** the card names the direction, and the keyboard, screen readers and speech recognition need to know which language they deal with.
On the item, one source can also hold words of several languages.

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
  "phrase": "what to overlook",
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
| `phrase` | no | The words that matter most, which the app sometimes leaves out for the user to fill in (QUO-3). Plain text, copied from `text` letter by letter, at most 6 words and 60 characters (FEED-22). |
| `clip` | no | The moment the quote is said, as a sound ([Media](./media.md#the-media-object)). Only for a podcast. |

Policies: `resurface`.
Its revision covers `kind`, `text`, `work.type`, `work.title`, `work.author` and `note`: the text fields normalized like `body`, the others like `term`, a missing field as an empty string. A `phrase` and a `clip` come after them, as the objects `{ "phrase": … }`, normalized like `term`, and `{ "clip": sha256 }`, each only when there is one, so quotes without them keep the revision they had.

### Command

A command to type, such as one for git or kubectl ([Exercises](./exercises.md#typing-commands-and-terms)).

```json
{
  "id": "git/undo-commit",
  "kind": "command",
  "policy": "memorize",
  "task": "Undo the last commit, but keep its changes staged",
  "command": "git reset --soft HEAD~1",
  "accept": ["git reset --soft HEAD^"],
  "note": "`HEAD~1` is the commit before the last one.",
  "revision": "sha256:…"
}
```

| Field | Required | Meaning |
| --- | --- | --- |
| `task` | yes | What the command does, the front of its card. Plain text, at most 200 characters. |
| `command` | yes | The command, on one line. Plain text, at most 500 characters. `<file>` stands for something the user fills in (EX-6). Write a redirection with a space, `sort < names.txt`, so it isn't taken for one. |
| `accept` | no | Other commands that count as right, at most 10, each at most 500 characters. |
| `note` | no | Anything worth knowing about it. Markdown, at most 2,000 characters. |

Policies: `memorize`, `reference`. Its tested fields are `task` and `command`.
Its revision covers `kind`, `task`, `command`, `accept` and `note`: `task` normalized like `term`, `note` like `body`, `command` and `accept` only without spaces at their ends, a missing `note` as an empty string and a missing `accept` as an empty list.

### List

Things that belong together, in an order or with a detail each, such as the OWASP Top 10 ([Exercises](./exercises.md#ordering-and-choosing)).

```json
{
  "id": "owasp-top-10",
  "kind": "list",
  "policy": "memorize",
  "title": "OWASP Top 10 (2025)",
  "ordered": true,
  "entries": [
    { "text": "Broken Access Control", "detail": "Users reach data or functions they have no permission for" },
    { "text": "Security Misconfiguration", "detail": "Insecure defaults, incomplete setups, or error messages that say too much" },
    { "text": "Software Supply Chain Failures", "detail": "Vulnerable or manipulated dependencies" }
  ],
  "revision": "sha256:…"
}
```

| Field | Required | Meaning |
| --- | --- | --- |
| `title` | yes | What the list holds, the front of its card. Plain text, at most 200 characters. |
| `ordered` | no | `true` when the order matters. It is then practised, and the entries show with their numbers. |
| `entries` | yes | 3 to 20 entries. No two have the same `text` or the same `detail`. |
| `entries[].text` | yes | The entry. Plain text, at most 200 characters. |
| `entries[].detail` | no | What tells it from the others. Plain text, at most 300 characters. It must not name the entry. |
| `note` | no | Anything worth knowing about the list. Markdown, at most 2,000 characters. |

Policies: `memorize`, `reference`. Its tested fields are `title` and `entries`.
Its revision covers `kind`, `title`, `ordered`, `entries` and `note`: each entry as the list of its `text` and `detail`, both normalized like `term`, a missing `ordered` as `false`, a missing `detail` or `note` as an empty string.

### Comparison

Two or three things that are easily mixed up, with statements that are true for one of them ([Exercises](./exercises.md#ordering-and-choosing)).

```json
{
  "id": "entity-value-object",
  "kind": "comparison",
  "policy": "memorize",
  "title": "Entity or value object?",
  "sides": ["Entity", "Value object"],
  "statements": [
    { "text": "Two with the same attributes are still different", "side": "Entity" },
    { "text": "Can't be changed once it is created", "side": "Value object" },
    { "text": "An order in a shop", "side": "Entity" },
    { "text": "A date range", "side": "Value object" }
  ],
  "revision": "sha256:…"
}
```

| Field | Required | Meaning |
| --- | --- | --- |
| `title` | yes | What is compared, the front of its card. Plain text, at most 200 characters. |
| `sides` | yes | 2 or 3 names, no two the same. Plain text, each at most 60 characters. |
| `statements` | yes | 4 to 12 statements, at least two for each side (FEED-18). No two have the same `text`. |
| `statements[].text` | yes | A statement that is true for exactly one side and doesn't name it. Plain text, at most 200 characters. |
| `statements[].side` | yes | The side it is true for, as `sides` has it. |
| `note` | no | Anything worth knowing about the difference. Markdown, at most 2,000 characters. |

Policies: `memorize`, `reference`. Its tested fields are `title`, `sides` and `statements`.
Its revision covers `kind`, `title`, `sides`, `statements` and `note`: each statement as the list of its `text` and `side`, all normalized like `term`, a missing `note` as an empty string.

### Diagram

Boxes and the arrows between them, which the app draws ([Diagrams](./diagrams.md)).

```json
{
  "id": "tcp-handshake",
  "kind": "diagram",
  "policy": "memorize",
  "title": "TCP three-way handshake",
  "type": "sequence",
  "boxes": ["Client", "Server"],
  "arrows": [
    { "from": "Client", "to": "Server", "text": "SYN" },
    { "from": "Server", "to": "Client", "text": "SYN-ACK" },
    { "from": "Client", "to": "Server", "text": "ACK" }
  ],
  "revision": "sha256:…"
}
```

| Field | Required | Meaning |
| --- | --- | --- |
| `title` | yes | What the diagram shows, the front of its card. Plain text, at most 200 characters. |
| `type` | yes | `flow`: boxes from top to bottom. `sequence`: two to four sides next to each other, and what they send each other. |
| `boxes` | yes | 2 to 12 names, no two the same. Plain text, each at most 40 characters. In a `sequence`, the 2 to 4 sides. |
| `arrows` | yes | 2 to 16 arrows, in a `sequence` at most 12 (FEED-20). There, they stand in the order they happen. |
| `arrows[].from`, `arrows[].to` | yes | Two different boxes, as `boxes` has them. |
| `arrows[].text` | in a `sequence` | What stands on the arrow. Plain text, at most 40 characters. |
| `hide` | no | 3 to 12 labels the exercise asks for (DIA-7): names of boxes or texts on arrows, each with one right place (FEED-21). Leave out boxes that could be swapped, such as two equal servers. Without it, all boxes of a `flow` and all texts of a `sequence`. |
| `note` | no | Anything worth knowing about it. Markdown, at most 2,000 characters. |

Policies: `memorize`, `reference`. Its tested fields are `title`, `boxes` and `arrows`.
Its revision covers `kind`, `title`, `type`, `boxes`, `arrows`, `hide` and `note`: each arrow as the list of its `from`, `to` and `text`, all normalized like `term`, a missing `text` or `note` as an empty string and a missing `hide` as an empty list.

### Lesson

A lesson of a course: a few minutes of text, with exercises of the feed's other items along the way ([Courses and lessons](./courses.md)).
A feed with lessons is a course, and its lessons come in the order of its items (CRS-1).

```json
{
  "id": "lessons/rating",
  "kind": "lesson",
  "policy": "study",
  "title": "How a card comes back",
  "unit": "Learning with notablia",
  "steps": [
    { "type": "text", "body": "After you turn a card over, you **rate** how well you remembered it." },
    { "type": "practice", "item": "ratings" },
    { "type": "text", "body": "FSRS turns your rating into the next review." },
    { "type": "practice", "item": "fsrs" }
  ],
  "revision": "sha256:…"
}
```

| Field | Required | Meaning |
| --- | --- | --- |
| `title` | yes | The lesson's title. Plain text, at most 200 characters. |
| `unit` | no | The unit the lesson belongs to, such as "Life" or "Works". Plain text, at most 100 characters. Consecutive lessons with the same unit form a group (CRS-1). |
| `steps` | yes | 1 to 50 steps, shown one at a time. Each has a `type`. |
| `steps[].type` | yes | `text` or `practice`. Later milestones add more (FEED-17). |
| `steps[].body` | for `text` | The text of a text step. Markdown, at most 10,000 characters, rendered like a concept's `body` (FEED-8). |
| `steps[].image` | no | For `text`: a picture beside the text, a media object with `alt` ([Media](./media.md#the-media-object)). |
| `steps[].item` | for `practice` | The ID of the item the step practises, an item of the same feed (FEED-16). |

Policies: `study`.

Its revision covers `kind`, `title`, `unit` and `steps`: `title` and `unit` normalized like `term`, a missing `unit` as an empty string, and each step as its fields sorted by name, without `x-` fields, with every text in them normalized like `body`.
Steps of every type are fingerprinted this one way, so a step of a type notablia learns later keeps its revision (FEED-17). In a step of any type, an object with a `src` and a `sha256` is a media object and takes part without its `src` (MEDIA-5).
Its skill is `study`, without a card: finishing the lesson records a study event (CRS-9). Its tested fields are `title` and `steps` (KIND-9), but it has no card, so a change to it is never a big change (UPD-9).

**Why typed steps:** sessions stay simple and predictable, while lessons grow into a more immersive and flexible way of teaching, with new kinds of step added one at a time ([Courses and lessons](./courses.md)).
A step's `type` lets an older app recognize a step it doesn't know and leave it out, instead of refusing the course.

## Rules

| ID | Rule |
| --- | --- |
| FEED-1 | A feed is a JSON object that passes the JSON Schema of its `format`. The schema allows no fields it doesn't define, except fields whose names start with `x-`, which notablia ignores. |
| FEED-2 | An item ID is 1 to 128 characters from `a-z`, `0-9`, `-`, `_`, `.` and `/`, and starts with a letter or digit. No two items of a feed share an ID. |
| FEED-3 | A feed is at most 5 MB and holds at most 10,000 items. |
| FEED-4 | A feed whose `format` is higher than the backend knows is refused as "newer format", not checked against an older schema. |
| FEED-5 | An item whose `kind` or `policy` notablia doesn't know yet is part of the feed's version but left out of learning: the backend doesn't store it until it learns that kind or policy ([Data model](./data-model.md), DATA-5). The preview counts such items. All other errors refuse the whole feed. |
| FEED-6 | An item's `revision` is `sha256:` followed by 64 lowercase hex digits: the SHA-256 of its normalized learning content (see [Revisions](#revisions)). For items notablia can learn, the backend recomputes it, and a feed with a wrong revision is refused. Items left out of learning (FEED-5) need only the form. In a file the user adds in the app, the backend fills in the missing revisions of the items it can learn before the checks (HOST-3). |
| FEED-7 | `source.homepage` and `items[].url` use `https`. Links inside a body are not checked; the app shows a link that doesn't use `https` as plain text (FEED-10). |
| FEED-11 | Media objects follow [Media](./media.md) (MEDIA-1 to MEDIA-5). Their files are not part of the feed and don't count towards FEED-3. |
| FEED-14 | `source.license` and `source.credits[].license` are identifiers from the [SPDX License List](https://spdx.org/licenses/), written as the list writes them, such as `CC-BY-SA-4.0`. `@notablia/feed` ships the list. The app links the source's license to its page, `https://spdx.org/licenses/<id>.html`. |
| FEED-15 | `source.credits` holds at most 20 works. Each has a `title`, and can have an `author`, a `url` that uses `https`, and a `license` (FEED-14). |
| FEED-16 | A practice step names an item of the same feed that is not a lesson and whose policy is `memorize` or `resurface`. No item is practised by more than one practice step in the feed. A step that names an item notablia doesn't learn yet (FEED-5) is left out of its lesson; every other mismatch refuses the feed. |
| FEED-17 | A step whose `type` notablia doesn't know yet is part of the lesson and its revision, but the app leaves it out of the lesson until it knows the type (KIND-5). Only its `type` is checked. A new step type is an addition to format 1 (KIND-6). |
| FEED-18 | A comparison's statements name only its `sides`, and each side has at least two. No two of its sides or statements, and no two entries of a list, have the same text, and no two entries the same detail, compared after normalizing. |
| FEED-19 | A diagram's arrows and its `hide` name only what is in the diagram, compared after normalizing, and no name or text is only spaces. Every box has an arrow, and in a `flow` no two arrows lead from the same box to the same other one. No two boxes have the same name, and no two entries of `hide` are the same. The exercise of a diagram to memorize asks for at least 3 labels, and each stands only once in the diagram. A `sequence` in which two arrows have the same text therefore needs `hide`. |
| FEED-20 | A diagram fits on a card. A `sequence` has at most 4 boxes and 12 arrows. A `flow` has at most 8 rows with at most 4 boxes each, and at most 3 arrows that go back or skip a row (DIA-2). The error says what is too much, such as "items[3]: 5 boxes stand next to each other (Payment, Warehouse, Newsletter, Archive, Invoice). At most 4 fit on a card." |
| FEED-21 | In a `flow` to memorize, each label the exercise asks for can be told from the others by what shows. Two places look the same when they have the same arrows: in the same directions, with the same texts, from and to places that look the same, where all texts asked for count as equal. A feed with two such places is refused, and the error names them: "items[3]: nobody can tell where App server 1 and App server 2 belong. Leave them out of hide, or give their arrows texts." In a `sequence`, the order tells the places apart. |
| FEED-22 | A quote's `phrase` stands exactly once in its `text`, as whole words and with the same capitals, where runs of spaces and a line break count as one space. In scripts without spaces between words, such as Chinese, it stands anywhere. It doesn't run over the end of a paragraph or a forced line break. It holds no Markdown signs (asterisks, underscores, backticks, tildes, pipes, backslashes, square and angle brackets), has at least 2 letters or digits, at most 6 words, and isn't the whole quote. It doesn't stand in a link's address or in code. A `clip` belongs to a quote whose `work.type` is `podcast`. |

**Why FEED-21:** two servers behind a proxy, or three boxes in a circle without texts, could stand in any order.
Asking for them would rate a right idea as a mistake.

**Why license fields:** a source based on someone else's work must credit it and state its own license.
The OWASP Top 10, for example, may be adapted only with credit and under the same license, CC BY-SA 4.0.
With the fields in the feed, the credit travels with it: the app shows both in the preview and in the [source's panel](./sources.md#the-source-panel).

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
The `image` of a word or a concept comes last, as the list `[sha256, alt]`, with `alt` normalized like `term`, or `[sha256]` for a word, and only when there is one. A concept's `accept` stands before it, as an object `{ "accept": […] }` with each name normalized like `term`, also only when it isn't empty: items without a picture keep the revision they had before the field existed, and a picture can't be mistaken for a sound.

Re-wrapping a paragraph changes its line breaks, and so its revision. The backend doesn't parse Markdown, so it can't tell a soft line break from a meaningful one.

`@notablia/feed` exports `revision(item)`.
A source's build computes revisions with it, and the backend recomputes them to check FEED-6.
An agent that writes a file for the app leaves them out, and the backend fills them in (HOST-3).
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
An agent that writes items reads the same descriptions, whether it writes a common feed in this repository with the [`write-feed` skill](./common-feeds.md#writing-common-feeds), a file for the app with the public [`notablia-feed` skill](./hosted-sources.md#the-notablia-feed-skill), or a hosted source through notablia's [MCP server](./mcp-server.md).
`pnpm --filter @notablia/feed schema` writes the file into `docs/schema/`; the docs site serves it as it is (DOCS-7).

## The sample feed

The sample feed is a short course on how notablia works, so a new user meets lessons first.
Its four lessons teach spaced repetition, FSRS, ratings, sessions, policies, sources, items and revisions, in about 13 concepts, each practised in its lesson:

| Lesson | Practises |
| --- | --- |
| 1. Why things come back | Spaced repetition, Retrieval practice, and Ebbinghaus's quote on spacing |
| 2. How a card comes back | The four ratings, FSRS, Desired retention, Learning steps |
| 3. Your day with notablia | Learning day, Session, Learning policy |
| 4. Where your items come from | Source, Feed, Item, Revision |

Two more book quotes about learning and memory, from works in the public domain, aren't part of a lesson, so a new user's sessions show quotes from the first day.
Three reference concepts hold tables to look up: **The four ratings at a glance**, **Learning policies compared** and **Feed item fields**, so Search has something to find from the first source on.

- It is the first [common feed](./common-feeds.md): it lives in the docs bundle as `docs/feeds/how-notablia-works/learn.json`, and the docs site publishes it at `https://docs.notablia.dev/feeds/how-notablia-works/learn.json` (CF-1, DOCS-7).
- It is written with the `write-feed` skill, like every common feed. `pnpm --filter @notablia/feed revisions docs/feeds/how-notablia-works/learn.json` fills in the revisions.
- Its items link to the docs pages that explain them.
- A test checks it against the schema and its revisions, so a broken sample feed fails CI.

**Why on the docs site:** adding the sample feed goes through exactly the same path as any other URL, and source authors can read a real example.

## How the rules are checked

- Unit tests in `packages/feed` check the schema with valid and invalid feeds (FEED-1 to FEED-5, FEED-7, FEED-11, FEED-14 to FEED-21) and the revisions, including that reformatting keeps a revision, code keeps its whitespace and a changed word doesn't keep it (FEED-6).
- A unit test in `packages/feed` generates the schema and compares it with `docs/schema/feed-1.json` (FEED-12, FEED-13).
- Unit tests of the app's Markdown renderer check what it renders and that HTML, images and `javascript:` links come out as plain text, including schemes disguised with capitals, whitespace or character references, such as `JavaScript:` and `java&#9;script:` (FEED-8 to FEED-10).
- A test in `apps/docs` checks the sample feed.

## Not chosen

| Option | Why not |
| --- | --- |
| HTML bodies, rendered by the source's build | Sanitizing becomes a security rule, and the look would depend on the source. |
| The backend computes revisions on its own | Then a source's CI couldn't compare versions with the same code before publishing. |
| The sample feed bundled with the app | It wouldn't go through the add-by-URL path, and every change would need an app release. |
