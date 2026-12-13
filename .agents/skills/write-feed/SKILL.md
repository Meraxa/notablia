---
name: write-feed
description: Use to turn an idea, a topic, a text or a link into learning items of a notablia common feed (docs/feeds/<slug>/learn.json), new or existing, and open a pull request for the owner's review. Covers choosing kinds and policies, sizing and naming items, checking facts, licenses and credits, and the checks to run.
---

# Writing a common feed

Common feeds are public feeds that notablia publishes for anyone, in `docs/feeds/<slug>/learn.json`.
`docs/architecture/common-feeds.md` is the contract (CF-1 to CF-7), and `docs/architecture/feed-format.md` defines every field (FEED-1 to FEED-15). Both win over this skill.
The [published schema](../../../docs/schema/feed-1.json) describes each kind and field; read it before you write items.

Everything you write is published to everyone once it is merged. Write it as carefully as a textbook.

## 1. Understand the request

- What should a learner be able to recall or look up afterwards? Ask the owner if the idea is vague; one question now saves a rewrite.
- Decide whether the items belong in an existing feed (list `docs/feeds/`) or a new one. One feed is one topic that someone would add as a whole.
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

A topic often wants both: a few memorize items for the core ideas, and one or two reference sheets for the details.

### Size and order

- **One idea per item.** If the body needs "and also", it is two items.
- **The term asks for exactly one thing.** "SQL injection" is good; "Injection attacks and their prevention" is two items.
- **A memorize body is short enough to recall:** two to four sentences, or a short list. Put the essential part in **bold** so a learner can check themselves quickly.
- **Order from basics to details.** New items are learned in feed order (SCH-6), so an item never depends on one further down.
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

## 4. A new feed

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

## 5. Fill in revisions and check

Write each item without `revision`, or with a placeholder, then let the tool compute them:

```bash
pnpm --filter @notablia/feed revisions docs/feeds/<slug>/learn.json
pnpm --filter @notablia/docs build
pnpm --filter @notablia/docs test   # CF-1, CF-2 and DOCS-7 for every common feed
pnpm check
```

The docs test names the first problem, such as "items[3].term is missing." Fix it and run the steps again. Never weaken a check to make a feed pass.

## 6. Open the pull request

Create a branch and open a pull request titled `feat(feeds): …`, for example `feat(feeds): add web security basics`. In its description:

- **What the feed is for**, in one or two sentences.
- **New, changed and removed items**, each by its term.
- **Sources and licenses:** each work in `source.credits`, and why the feed's license is what it is.
- **Left out:** the items you couldn't back up, and anything you weren't sure of, so the owner checks it first.

The owner reviews every item before it is merged. Once merged, the docs site publishes the feed, and the app's catalog lists it with the next deployment.
