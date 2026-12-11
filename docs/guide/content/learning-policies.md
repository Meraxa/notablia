---
type: Explanation
title: Learning policies
description: "Memorize, resurface and reference: what each policy means for when and how items come back."
status: draft
tags: [guide, content]
x-notablia-planned: M4b
---

# Learning policies

Not everything you write down should be learned the same way.
A definition you want to know by heart, a quote you want to meet again now and then, and a cheat sheet you only look up are three different things.
Each item in notablia has a **learning policy** that says which of them it is.

## The policies

| Policy | For | Comes back | Right or wrong | Example |
| --- | --- | --- | --- | --- |
| **Memorize** | What you want to recall | On a spaced-repetition schedule, just before you would forget it | Yes: you rate how well you remembered | A definition, the OWASP Top 10 |
| **Resurface** | What you want to meet again | A few at a time, at random, now and then | No: you only say whether you want it more or less often | A book or podcast quote |
| **Reference** | What you want to look up | Never: you find it with **Search** | No | A table of git commands |

What isn't learning material at all, such as a journal entry, simply isn't in a feed.

## Where each policy shows up

| | Memorize | Resurface | Reference |
| --- | --- | --- | --- |
| **Today** | "12 to review" and "10 new" | "3 quotes" | Not counted |
| **Sessions** | Flip cards, rated Again to Easy | Quote cards, with Less often, Fine and More often | Never |
| **Search** | Found, with when it comes back next | Found, with when it last came back | Found |
| **Settings** | **New items per day** | **Quotes per day** | None |

- **Memorize** is described in [Answer exercises and rate yourself](../learning/answer-and-rate.md).
- **Resurface** is described in [Resurfacing quotes](./resurfacing-quotes.md).
- **Reference** is described in [Reference items](./reference-items.md).

When you add a source, its preview counts its items by policy, such as "19 items: 13 to memorize, 3 to resurface, 3 for reference." (see [Add a source by URL](../sources/add-a-source.md)).

## Who decides

The source decides each item's policy, not the app.
Each kind of content has its usual policy: concepts are memorized, quotes resurface.
An author can make a concept a reference item instead.
In your own notes you set it per page or per item (see [Write notes and concepts](../authors/write-notes-and-concepts.md)).

| Kind | Policies it can have |
| --- | --- |
| Concept | Memorize (usual) or reference |
| Quote | Resurface |

Later kinds, such as vocabulary, lists and commands, bring their own (see [Milestones](../../milestones.md)).

## When a policy changes

If a source changes an item's policy, your progress stays with the item.
A concept you memorized that becomes a reference item leaves your sessions and Today's counts, but its history is kept.
If it becomes a memorize item again, it carries on where it stopped, as if you had paused it.

How each policy is scheduled is described in [Scheduling](../../architecture/scheduling.md).
