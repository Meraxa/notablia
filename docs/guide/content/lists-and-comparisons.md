---
type: Explanation
title: Lists and comparisons
description: You put lists in order, match details to their entries, and sort statements to the side they belong to.
status: draft
tags: [guide, content]
---

# Lists and comparisons

Some things only make sense together: ten risks in their order, or two ideas that are easily mixed up.

The first time, a list or a comparison comes as a flip card, so you see it as a whole before you are asked about it.

## Put a list in order

The entries stand below each other in a mixed order.
Select the one that comes first, then the next, and so on.
If something else comes before it, notablia says so, and you try again.

![An ordering exercise in the session window: two gRPC steps in place, two to choose from, and the notice Not yet. Something else comes before it.](./images/list-order.png)

## Match details to their entries

In a list whose entries have an explanation, such as the OWASP Top 10, notablia shows one explanation at a time, and you select what it belongs to.

![A matching exercise in the session window: an OWASP Top 10 explanation, Which one is this? and five choices](./images/list-match.png)

## Compare two things

A comparison works the same way: you see a statement, such as "Two with the same attributes are still different", and select the side it is true for, **Entity** or **Value object**.

![A comparison card in the session window: a statement, Which one is this true for? and the choices Entity and Value object](./images/comparison.png)

## How it is rated

At the end you see what was asked, with your mistakes marked, and when it comes back.
notablia rates it for you:

| Mistakes | Rating |
| --- | --- |
| None | **Good** |
| One | **Hard** |
| More | **Again** |

![The ordering exercise result: 1 mistake, the gRPC steps in order with the missed one marked, the time until the next review and Continue](./images/list-result.png)

## Long lists

A list with more than five entries is asked in parts that take turns: places 1 to 5 one time, places 6 to 10 another time.
A comparison with more than six statements works the same way.
The flip card, which also comes up now and then, shows all of it.

The rules behind this are described in [Exercises](../../architecture/exercises.md).
