---
type: Explanation
title: Common feeds
description: The public feeds notablia publishes for anyone - where they live, how the app's catalog lists them, and how an agent writes them with the write-feed skill.
status: draft
tags: [architecture, feeds, catalog, skills, licenses]
---

# Common feeds

Common feeds are public feeds that notablia publishes for anyone, such as the [sample feed](./feed-format.md#the-sample-feed).
[Add a common feed](../guide/sources/add-a-common-feed.md) describes what users see.
Apart from how they are found, they are ordinary feeds: a user adds one through the same preview and subscription as any address ([Sources](./sources.md)), and its new versions arrive like any source's ([Content updates](./content-updates.md)).

## Where they live

| ID | Rule |
| --- | --- |
| CF-1 | Each common feed is `docs/feeds/<slug>/learn.json`, and the docs site serves it at `https://docs.notablia.dev/feeds/<slug>/learn.json` (DOCS-7). A slug is 1 to 64 characters from `a-z`, `0-9` and `-`, and starts with a letter. It never changes once merged. |
| CF-2 | Every common feed passes the feed's checks (FEED-1 to FEED-15), has `notablia` as its `source.author`, and has a `source.description` and a `source.license`. |

The sample feed is `docs/feeds/how-notablia-works/learn.json`.

**Why in the docs bundle:** the docs site already publishes the sample feed, for free and from `main`.
Each common feed is reviewed in a pull request like any other change, and git keeps its history.
No backend is needed to publish one.

**Why a slug never changes:** the URL identifies a feed (SRC-7).
A new URL would be a new feed, and every subscriber would lose the old one's updates and start over (SRC-24).

## The catalog

| ID | Rule |
| --- | --- |
| CF-3 | The app's build reads every `docs/feeds/*/learn.json` and bundles the catalog: each feed's URL, title, description and number of items, ordered by title. A feed that breaks CF-1 or CF-2 fails the build. |
| CF-4 | The panel **Add something to learn** shows "Feeds from notablia" below the feed address, with "Free to add, written for anyone who wants to learn these topics." Each feed is a row with its title, its description and, at its end, its number of items, such as "19 items", or "Added" when the user subscribes to its URL (SRC-7). |
| CF-5 | Selecting a feed in the catalog opens its preview at once, without the feed address, as if its address had been checked. **Back** returns to **Add something to learn**. A feed the user already has shows "You already have this source." (SRC-8). |
| CF-6 | Without a connection, the catalog still shows, and its rows can't be selected. The panel's offline note (SRC-11) covers them. |
| CF-7 | Without a source, the home page asks "What do you want to learn?" and lists notablia's feeds with **Add** to open each feed's preview (HOME-17). It also offers ways to add something from an agent, a file or an address. The **Add** button in the bar and the **Add something to learn** card in **Library** open the same panel (HOME-15). |

**Why the catalog is built into the app:** the common feeds and the app live in one repository, and the same merge to `main` deploys both.
Reading the feeds at build time needs no request at runtime, works offline, and needs no new address in the page's `connect-src` ([App shell](./app-shell.md)).

**If the common feeds move to their own repository** ([Vision](../vision.md#open-questions), question 6), this has to change.
The app's build can then no longer read them.
The feeds' repository would publish the catalog as a file instead, and the app would fetch it, with its address in `connect-src` and a state for when it can't be loaded.

## Writing common feeds

An agent writes common feeds with the project skill `write-feed` (`.agents/skills/write-feed/SKILL.md`).
It turns an idea, a topic, a text or a link into items of a new or an existing common feed, and opens a pull request that the owner reviews.
How to plan and write items and lessons lives in one place, the public [`notablia-feed` skill](./hosted-sources.md#the-notablia-feed-skill), which anyone's agent uses to write a file for the app; `write-feed` reads it and adds what a common feed needs.

Together, the two skills tell the agent how to:

- **Choose kinds and policies** from the descriptions in the [published schema](./feed-format.md#the-published-schema): a concept to memorize for something to recall, a reference concept for a cheat sheet to look up, a quote to resurface.
- **Size items:** one idea per item, a term that asks for exactly one thing, and a body short enough to recall. Items come in the order they are best learned, basics first, because new items are learned in feed order (SCH-6).
- **Name items:** an ID is made from the term once and never changed or reused, since a new ID counts as a removed item and a new one, and its progress is parked ([Content updates](./content-updates.md)).
- **Check facts:** where a fact can be checked, the agent checks it against a reliable source and puts that page in the item's `url`, so **Open in source** leads to it. An item it can't back up is left out and listed in the pull request. Common knowledge, such as words and their translations, needs no source.
- **Write in its own words:** it never copies passages, except for quotes.
- **Respect licenses:** it checks the license of every work it bases a feed on, and names each one in `source.credits`, with its title, author, address and license. A feed's own `source.license` is `CC-BY-4.0`, unless a work it is based on requires its adaptations to be shared under the same license, such as `CC-BY-SA-4.0`; then it is that license. A work whose license doesn't allow adaptations, or that has no license, is not used as a base; it can still back up a fact as an item's `url`.
- **Quote only the public domain:** quotes in a common feed come from works in the public domain.
- **Finish:** it fills in the revisions with `pnpm --filter @notablia/feed revisions <file>`, runs the checks, and opens a pull request that lists the new, changed and removed items and the items it left out.

**Why checking facts is a habit, not a check:** a test can't tell whether a fact is right.
A cited source makes the owner's review quicker, and **Open in source** lets learners check an item themselves.

## How the rules are checked

- A test in `apps/docs` checks every common feed with `@notablia/feed`, including its revisions, its slug, its author, description and license (CF-1, CF-2), and that the docs site publishes it unchanged at `/feeds/<slug>/learn.json` (DOCS-7).
- Unit tests of the catalog's build read a folder of test feeds, and check the order and that a broken feed fails (CF-3).
- Unit tests and stories show the catalog in **Add something to learn**, a feed the user has, the offline state, and the home page without a source (CF-4, CF-6, CF-7).
- An end-to-end test adds a common feed from the catalog and finds it marked "Added" afterwards (CF-4, CF-5). Like every end-to-end test, it serves the feeds itself ([Tooling](../development/tooling.md)).

## Trade-offs

- **A new feed can show before it is published.** The app and the docs site deploy separately after a merge, so for a few minutes the catalog can list a feed that the docs site doesn't serve yet. Its preview then says that notablia couldn't load the address.
- **Preview environments list their branch's feeds at production addresses.** A feed added in a pull request can be added in the app only once it is merged.
- **The sample feed's address changed** from `/sample/learn.json` to `/feeds/how-notablia-works/learn.json`. A subscription to the old address fails its update checks (UPD-23); adding the sample feed again from the catalog starts its progress fresh.

## Not chosen

| Option | Why not |
| --- | --- |
| A catalog file that the app fetches | It needs a request, a `connect-src` address and a failure state, for feeds that ship with the app anyway. It comes if the feeds move to their own repository. |
| Common feeds as hosted sources | A hosted source has one owner, and no pull request to review or history in git. Hosted sources are for content that has no repository ([Hosted sources](./hosted-sources.md)). |
| A docs page per feed for its license and credits | The app wouldn't show them. License fields in the feed serve every source, not only common feeds. |
| Keeping the sample feed at `/sample/` | Two layouts, and a special case in the catalog's build. |
