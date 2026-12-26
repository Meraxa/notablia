---
type: How-to
title: Write a course
description: Turn a topic into a course, with lessons in order, units, and the items each lesson teaches.
status: draft
tags: [guide, authors, courses]
---

# Write a course

A course is a feed with lessons.
Its items are the things worth keeping, such as concepts and quotes; its lessons teach them one after another, and each lesson hands the items it practised to the learner's reviews ([Work through a course](../learning/courses.md)).

You rarely write a course by hand: an agent researches the topic and writes it for you to review.
notablia's skill `notablia-feed` tells any agent how, and the agent hands you a file to add in the app ([Write with your agent](./write-with-your-agent.md)); in the notablia repository, the `write-feed` skill builds on it to write common feeds ([Common feeds](../../architecture/common-feeds.md)).
This page explains what a good course holds, so you can review what the agent wrote.

## Plan the course

1. **Collect the items first.** Write the facts, terms and quotes a learner should keep as items, as in any feed: one idea per item, short enough to recall.
2. **Split them into lessons.** A lesson teaches three to six items and takes about five minutes. Each item belongs to at most one lesson.
3. **Order the lessons.** Learners take them strictly in order, so a lesson may build on every lesson before it, never on one after it.
4. **Group them into units** when the course has more than six or so lessons, such as "Life", "Works" and "Legacy".

Items no lesson practises, such as reference sheets or a few extra quotes, are learned as usual: they come as new items in feed order or through the daily quotes.

## Write a lesson

A lesson is an item of the kind `lesson`, with the policy `study`.
It has a title, an optional unit, and its steps:

```json
{
  "id": "lessons/great-wave",
  "kind": "lesson",
  "policy": "study",
  "title": "The Great Wave",
  "unit": "Works",
  "steps": [
    { "type": "text", "body": "Around 1831, Hokusai published a series of prints of **Mount Fuji**…" },
    { "type": "practice", "item": "thirty-six-views" },
    { "type": "text", "body": "The best known of them shows a huge wave about to break over three boats…" },
    { "type": "practice", "item": "great-wave" }
  ],
  "revision": "sha256:…"
}
```

- A **text step** holds Markdown, like a concept's body. Keep each one short: a paragraph or two that a learner reads on a phone.
- A **practice step** names an item of the same feed. The learner answers it as in a session, and that answer is the item's first review.
- Put each practice step right after the text that explains its item, so the learner recalls what they have just read.
- The lesson's place in the feed is its place in the course. Its items can be anywhere in the feed, but keeping them next to their lesson makes the feed easier to read.

Lessons will gain more kinds of steps over time, such as multiple choice with an explanation for each answer.
A step of a kind an older app doesn't know is left out there, so a course never breaks.

## Check the course

notablia refuses a course when a practice step names an item that doesn't exist, a lesson, a reference item, or an item another lesson already practises.
Run the same checks as for any feed before you publish it; [The feed format](./feed-format.md) lists them, and [Feed format](../../architecture/feed-format.md#lesson) defines every field of a lesson.

When you change a published course, learners who finished a changed lesson see it marked "Updated", and a new lesson takes its place in the order ([Content updates](../../architecture/content-updates.md)).
Never change a lesson's or an item's ID: the learner's progress belongs to it.
