---
type: Explanation
title: Diagrams
description: Diagrams hide their labels, and you put each one back in its place.
status: draft
tags: [guide, content]
---

# Diagrams

A diagram shows how things work together: which part talks to which, and what comes next.
You remember it best by filling it in yourself.

## Two sorts of diagrams

| Sort | Shows | Example |
| --- | --- | --- |
| Flow | Boxes from top to bottom, with arrows between them | How a request reaches a web application |
| Exchange | Two to four sides, and what they send each other in turn | The TCP handshake between client and server |

notablia draws every diagram itself, in the colors of your theme and small enough to see as a whole.

## Fill in the labels

The first time, a diagram comes as a flip card: its title, then all of it.
After that, notablia sometimes hides some of its labels:

1. One of the empty places is marked with "?". Think of what belongs there.
2. Select the label beside the diagram. If it is right, it moves into its place, and the next place is marked.
3. If it isn't, the right one appears in its place. Select **Continue** to go on.

![A diagram exercise in the session window: a request from Browser to Database with three empty places, one of them marked with ?, and beside it What belongs in the marked place? with CDN, Database and Reverse proxy](./images/diagram-fill.png)

At the end you see the whole diagram, with your mistakes marked, and when it comes back.

![The result: 1 mistake, the whole diagram with the missed label marked with a cross, its note, when it comes back and Continue](./images/diagram-result.png)

notablia rates it for you: **Good** without a mistake, **Hard** with one, **Again** with more, as with [lists and comparisons](./lists-and-comparisons.md#how-it-is-rated).

A diagram with more than five hidden labels is asked in parts that take turns.

## Look it up

[Search](./reference-items.md) finds a diagram by its title and its labels, and shows it as a whole.
With a screen reader, you hear it as a list of its arrows, such as "Browser to CDN: HTTPS".

How to write one is described in [Draw diagrams](../authors/draw-diagrams.md), and the rules behind it in [Diagrams](../../architecture/diagrams.md).
