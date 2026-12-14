---
name: write-feed
description: Use to turn an idea, a topic, a text or a link into learning items or a course of a notablia common feed (docs/feeds/<slug>/learn.json), new or existing, and open a pull request for the owner's review. Covers choosing kinds and policies, sizing and naming items, planning and writing lessons, checking facts, licenses and credits, and the checks to run.
---

# Writing a common feed

Common feeds are public feeds that notablia publishes for anyone, in `docs/feeds/<slug>/learn.json`.
`docs/architecture/common-feeds.md` is the contract (CF-1 to CF-7), `docs/architecture/feed-format.md` defines every field (FEED-1 to FEED-17), and `docs/architecture/courses.md` how lessons behave (CRS-1 to CRS-19). All three win over this skill.
The [published schema](../../../docs/schema/feed-1.json) describes each kind and field; read it before you write items.

Everything you write is published to everyone once it is merged. Write it as carefully as a textbook.

## 1. Understand the request

- What should a learner be able to recall or look up afterwards? Ask the owner if the idea is vague; one question now saves a rewrite.
- Decide whether the items belong in an existing feed (list `docs/feeds/`) or a new one. One feed is one topic that someone would add as a whole.
- Decide whether the feed is a **course**: a topic someone wants to be taught, step by step, wants lessons (see [4. A course](#4-a-course)); a collection to keep, such as a cheat sheet or a list of terms, doesn't. Ask the owner when it isn't clear.
- Collect the works you base the feed on: their title, author, address and license. Check each license on the work's own site, not from memory.

## 2. Check the licenses first

Before writing anything, decide what you may use:

| The work's license | You may |
| --- | --- |
| Public domain, CC0, CC BY | Base items on it, and quote it. Credit it. |
| CC BY-SA (or another share-alike license) | Base items on it and credit it; the feed's own `source.license` becomes that same license, such as `CC-BY-SA-4.0`. |
| CC BY-ND, "all rights reserved", or no license stated | Not use it as a base. It can still back up a fact you write in your own words, as an item's `url`. |
| CC BY-NC | Ask the owner first. |

- A feed's `source.license` is `CC-BY-4.0` unless a work it is based on requires share-alike.
- Every work the feed is based on goes into `source.credits`: `title` (required), `author`, `url` and `license`, all from the work itself. Licenses are SPDX identifiers written as the [SPDX list](https://spdx.org/licenses/) writes them (FEED-14).
- Quotes (`kind: "quote"`) in a common feed come only from works in the public domain. When in doubt, leave the quote out.

## 3. Write the items

### Kind and policy

| What it is | Kind and policy |
| --- | --- |
| Something to recall: a term, a rule, a fact, a definition | `concept`, `memorize`: `term` is the question side, `body` the answer |
| Something to look up, not learn by heart: a table, a list of options, a cheat sheet | `concept`, `reference`: `term` names the sheet, `body` usually holds a table |
| A sentence worth meeting again now and then | `quote`, `resurface` |
| A few minutes of teaching that introduces some of the items above | `lesson`, `study` (see [4. A course](#4-a-course)) |

A topic often wants both: a few memorize items for the core ideas, and one or two reference sheets for the details.

### Size and order

- **One idea per item.** If the body needs "and also", it is two items.
- **The term asks for exactly one thing.** "SQL injection" is good; "Injection attacks and their prevention" is two items.
- **A memorize body is short enough to recall:** two to four sentences, or a short list. Put the essential part in **bold** so a learner can check themselves quickly.
- **Order from basics to details.** New items are learned in feed order (SCH-6), so an item never depends on one further down. In a course, lessons are taken in feed order too (CRS-1).
- **10 to 40 items** is a good size for a new feed; more can follow in later pull requests.

### Bodies

- Bodies are Markdown, of which the app renders paragraphs, emphasis, inline code, code blocks, lists, block quotes, links and tables (FEED-8). Headings, images and HTML show as plain text (FEED-9).
- Write in your own words. Never copy a passage from a source, except in a quote.
- Write in the feed's `source.language`. Plain, short sentences.

### IDs

- Make each ID once from the term: lowercase, `a-z`, `0-9` and `-`, such as `sql-injection` (FEED-2).
- **Never change or reuse an ID once it is merged.** A changed ID counts as a removed item and a new one, and learners lose its progress. To fix a term, keep the ID.
- In an existing feed, keep every existing item unless the owner asked to remove it, and keep the order of what is already there.

### Facts and sources

- Where a fact can be checked, check it against a reliable source (an official specification, a standard, the original author, a well-known reference) and put that page in the item's `url`. **Open in source** leads learners there.
- An item you can't back up is left out, and listed in the pull request instead.
- Common knowledge, such as words and their translations or the definition of a well-known term, needs no source.

## 4. A course

A course is a feed with lessons: each lesson teaches a few of the feed's items, and hands them to the learner's reviews once it is finished (CRS-4, CRS-5). `docs/guide/authors/write-a-course.md` is the author's view, and `docs/feeds/how-notablia-works/learn.json` a complete example.

### Plan it

1. **Write the items first**, as in section 3. They are what the learner keeps; the lessons only introduce them.
2. **Split them into lessons** of three to six items, about five minutes each. Each item is practised by at most one lesson (FEED-16).
3. **Order the lessons.** Learners take them strictly in order and can't skip one (CRS-2), so a lesson builds only on the lessons before it.
4. **Give lessons a `unit`** when the course has more than about six, such as "Life", "Works" and "Legacy". Consecutive lessons with the same unit form a group (CRS-1).
5. **Leave some items out of lessons** when they aren't for learning in order: reference sheets, and a few quotes so sessions have some from the first day. Items no lesson practises are learned as usual.

### Write a lesson

```json
{
  "id": "lessons/why-things-come-back",
  "kind": "lesson",
  "policy": "study",
  "title": "Why things come back",
  "steps": [
    { "type": "text", "body": "notablia brings back what you learn **just before you would forget it**. … This is **spaced repetition**." },
    { "type": "practice", "item": "spaced-repetition" }
  ],
  "url": "https://docs.notablia.dev/guide/getting-started/what-is-notablia/"
}
```

- **IDs** start with `lessons/` and come from the title, like any ID: never change one once merged, since a learner's finished lessons belong to it.
- **Titles** say what the lesson is about in a few words, such as "How a card comes back"; the app shows "Lesson 2 of 4" next to them.
- **A text step** is a paragraph or two of Markdown, read on a phone. It explains one idea, in other words than the item's body, and names the item's term in **bold**, so the exercise right after it can be answered.
- **A practice step** names an item of the same feed whose policy is `memorize` or `resurface`, never a lesson or a reference item (FEED-16). Put it right after the text that explains its item: the learner recalls what they just read, and that answer is the item's first review.
- **Alternate** text and practice. A lesson ends with a practice step, so it doesn't end on reading.
- **Only `text` and `practice`** exist for now. Don't invent other step types: an app that doesn't know a type leaves the step out (FEED-17).
- **Place** each lesson right before the items it practises in the feed, so a reviewer reads them together.
- **Changing** a published lesson marks it "Updated" for learners who finished it (CRS-12). A new lesson added between finished ones becomes the learner's next lesson (CRS-3), so add new lessons at the end where you can.

## 5. A new feed

Create `docs/feeds/<slug>/learn.json`. The slug is the feed's address and **never changes once merged** (CF-1): 1 to 64 characters from `a-z`, `0-9` and `-`, starting with a letter.

```json
{
  "format": 1,
  "source": {
    "title": "Web security basics",
    "author": "notablia",
    "homepage": "https://docs.notablia.dev/",
    "language": "en",
    "description": "The ten most critical risks to web applications, and how to prevent each one.",
    "license": "CC-BY-SA-4.0",
    "credits": [
      {
        "title": "OWASP Top 10:2021",
        "author": "OWASP Foundation",
        "url": "https://owasp.org/Top10/",
        "license": "CC-BY-SA-4.0"
      }
    ]
  },
  "items": []
}
```

- `author` is always `notablia`, and `description` and `license` are required for common feeds (CF-2).
- `description` is one sentence, at most 200 characters; the catalog in the app shows it under the title.
- `title` is at most 100 characters.

## 6. Fill in revisions and check

Write each item without `revision`, or with a placeholder, then let the tool compute them:

```bash
pnpm --filter @notablia/feed revisions docs/feeds/<slug>/learn.json
pnpm --filter @notablia/docs build
pnpm --filter @notablia/docs test   # CF-1, CF-2 and DOCS-7 for every common feed
pnpm check
```

The docs test names the first problem, such as "items[3].term is missing." Fix it and run the steps again. Never weaken a check to make a feed pass.

## 7. Open the pull request

Create a branch and open a pull request titled `feat(feeds): …`, for example `feat(feeds): add web security basics`. In its description:

- **What the feed is for**, in one or two sentences.
- **New, changed and removed items**, each by its term, and for a course its lessons in order, each with the items it practises.
- **Sources and licenses:** each work in `source.credits`, and why the feed's license is what it is.
- **Left out:** the items you couldn't back up, and anything you weren't sure of, so the owner checks it first.

The owner reviews every item before it is merged. Once merged, the docs site publishes the feed, and the app's catalog lists it with the next deployment.
