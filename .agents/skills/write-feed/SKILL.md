---
name: write-feed
description: Use to turn an idea, a topic, a text or a link into learning items or a course of a notablia common feed (docs/feeds/<slug>/learn.json), new or existing, and open a pull request for the owner's review. Builds on the notablia-feed skill, which holds how to plan and write items and lessons, and adds what a common feed needs - its rules, licenses for public feeds, revisions, the checks to run and the pull request.
---

# Writing a common feed

Common feeds are public feeds that notablia publishes for anyone, in `docs/feeds/<slug>/learn.json`.
`docs/architecture/common-feeds.md` is the contract (CF-1 to CF-7), `docs/architecture/feed-format.md` defines every field (FEED-1 to FEED-17), and `docs/architecture/courses.md` how lessons behave (CRS-1 to CRS-19). All three win over this skill.

**Read [`notablia-feed`](../notablia-feed/SKILL.md) first.** It holds how to understand the request, choose kinds and policies, size, order and name items, plan and write lessons, and back up facts. This skill adds what a common feed needs, and wins where the two differ:

| `notablia-feed` says | For a common feed |
| --- | --- |
| `source.author` is your name | `source.author` is `notablia` (CF-2). |
| `source.description` is optional | It is required (CF-2); the catalog shows it under the title. |
| `source.license` is optional | It is required (CF-2): see [1. Check the licenses first](#1-check-the-licenses-first). |
| Quote what a work says, word for word | Quote only works in the public domain. When in doubt, leave the quote out. |
| Leave out `revision` | Fill in the revisions with the tool ([3. Fill in revisions and check](#3-fill-in-revisions-and-check)): a feed published at an address needs them (FEED-6). |
| Change only what the user asked for in a file they exported | In an existing feed, keep every existing item unless the owner asked to remove it, and keep the order of what is already there. |
| List what you left out in your summary, and hand over the file | List it in the pull request ([4. Open the pull request](#4-open-the-pull-request)). |

Everything you write is published to everyone once it is merged. Decide first whether the items belong in an existing feed (list `docs/feeds/`) or a new one: one feed is one topic that someone would add as a whole.

## 1. Check the licenses first

Before writing anything, decide what you may use:

| The work's license | You may |
| --- | --- |
| Public domain, CC0, CC BY | Base items on it, and quote it. Credit it. |
| CC BY-SA (or another share-alike license) | Base items on it and credit it; the feed's own `source.license` becomes that same license, such as `CC-BY-SA-4.0`. |
| CC BY-ND, "all rights reserved", or no license stated | Not use it as a base. It can still back up a fact you write in your own words, as an item's `url`. |
| CC BY-NC | Ask the owner first. |

- A feed's `source.license` is `CC-BY-4.0` unless a work it is based on requires share-alike.
- Every work the feed is based on goes into `source.credits`, with its license as an SPDX identifier written as the [SPDX list](https://spdx.org/licenses/) writes them (FEED-14).

## 2. A new feed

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

`docs/feeds/how-notablia-works/learn.json` is a complete course.

## 3. Fill in revisions and check

Write each item without `revision`, then let the tool compute them:

```bash
pnpm --filter @notablia/feed revisions docs/feeds/<slug>/learn.json
pnpm --filter @notablia/docs build
pnpm --filter @notablia/docs test   # CF-1, CF-2 and DOCS-7 for every common feed
pnpm check
```

The docs test names the first problem, such as "items[3].term is missing." Fix it and run the steps again. Never weaken a check to make a feed pass.

## 4. Open the pull request

Create a branch and open a pull request titled `feat(feeds): …`, for example `feat(feeds): add web security basics`. In its description:

- **What the feed is for**, in one or two sentences.
- **New, changed and removed items**, each by its term, and for a course its lessons in order, each with the items it practises.
- **Sources and licenses:** each work in `source.credits`, and why the feed's license is what it is.
- **Left out:** the items you couldn't back up, and anything you weren't sure of, so the owner checks it first.

The owner reviews every item before it is merged. Once merged, the docs site publishes the feed, and the app's catalog lists it with the next deployment.
