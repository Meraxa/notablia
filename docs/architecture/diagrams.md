---
type: Explanation
title: Diagrams
description: How a diagram is described as boxes and arrows, how the app draws it, and how its hidden labels are asked for and rated.
status: draft
tags: [architecture, diagrams, exercises, accessibility]
---

# Diagrams

Some things are easiest to remember as a picture: which part talks to which, and what comes next.
A diagram is an item of its own kind ([Item kinds](./item-kinds.md)). The feed describes it as text, its boxes and the arrows between them, and the app draws it.
Its exercise hides some of the labels, and the user puts them back.

The fields are described in [Feed format](./feed-format.md#diagram), and the other exercises for notes in [Exercises](./exercises.md).
Everything on this page runs on the device, offline.

## What a diagram is

| Type | Shows | Example |
| --- | --- | --- |
| `flow` | Boxes from top to bottom, with arrows from one to the next | The way of a request, the steps of a process, a cycle |
| `sequence` | Two to four sides next to each other, and what they send each other, one below the other | A handshake, a sign-in |

Both have the same fields: `boxes`, which are the sides of a sequence, and `arrows`, which are its messages.

## How it is drawn

| ID | Rule |
| --- | --- |
| DIA-1 | The app draws a diagram as SVG from the item's fields, with the colors of the current theme. Nothing in a feed is inserted as SVG or HTML. A diagram is as wide as its place, about 460 pixels on a card (DIA-13), and as high as it needs to be. It is never narrower than 352 pixels: in a narrower place, such as a page enlarged to 400%, the drawing scrolls sideways in its own area, which the keyboard reaches (HOME-19). |
| DIA-2 | In a `flow`, a box stands one row below the lowest box with an arrow to it. The boxes of a row stand next to each other in the order of `boxes`. An arrow **goes back** when it closes a circle. To find these, the arrows are followed from each box that no arrow leads to, then from each box not reached yet, both in the order of `boxes`; each way is followed to its end before the next one, in the order of `arrows`. An arrow that leads to a box on the way it was reached by goes back, and doesn't count for the rows. |
| DIA-3 | An arrow to the next row is a straight line. One that goes back or skips a row runs beside the boxes, on the right, each in a lane of its own. An arrow's text stands on its line, each at a height of its own, so no two texts cover each other. Close to an edge, a text moves inside the drawing; its empty place stays on the line. |
| DIA-4 | In a `sequence`, the boxes stand next to each other at the top, each with a line below it. The arrows follow from top to bottom in the order of `arrows`, each with its text above it. |
| DIA-5 | Texts are broken into lines between words. The texts in a row's boxes get the largest of four sizes, 15 to 12 pixels, in which no word has to be broken; a word that is too long even then is broken with a hyphen. Texts on arrows have 13 pixels and are at most 190 pixels wide, in a `sequence` as wide as their arrow, and at least 150 pixels. All sizes grow with the text size the user has set in the browser. |
| DIA-6 | Screen readers get the diagram as a numbered list of its arrows in words, such as "Browser to CDN: HTTPS", instead of the drawing. |

**Why text and not a picture:** a language model writes boxes and arrows reliably, and through every way into notablia: a file, an upload and the [MCP server](./mcp-server.md), which takes no files.
The app can draw it for any width and in both themes, hide any label, and read it aloud.

**Why the feed is checked for its layout (FEED-20):** five boxes next to each other have no room for their names, and a diagram higher than the window can't be seen as a whole.
The author hears about it from the check, not the learner from the card.
The check doesn't measure words: a long one in a narrow box is broken with a hyphen (DIA-5).
The rows are therefore worked out in `@notablia/feed`, once for the check and the drawing.

## How it is practised

A diagram has one skill, `recall`, and follows EX-1 to EX-3: it first comes as a flip card, its title and then the whole diagram with its note, and later its exercise is drawn from the flip card and **Fill in**, each equally likely.

| ID | Rule |
| --- | --- |
| DIA-7 | **Fill in** asks for the labels in `hide` or, without it, for all boxes of a `flow` and all texts of a `sequence`. At most 5 are asked at once: more are split into parts of nearly the same size, boxes first and then arrows, in the feed's order. The parts take turns as in EX-9, and the card says "Part 2 of 2". Labels of other parts show. |
| DIA-8 | The labels asked for are empty places, and one of them is marked with a border and "?". A hidden box keeps the place it has in the finished diagram, and every hidden text on an arrow is an equally wide field, so nothing moves when a label appears, and its size doesn't give it away. |
| DIA-9 | Beside the diagram stand "What belongs in the marked place?" and the labels that have no place yet as buttons, one below the other in alphabetical order. The places are marked in a drawn order (EX-2). A right choice puts the label into its place and marks the next one at once, and the first button left takes the focus. |
| DIA-10 | After a wrong choice, the right label appears in its place, the buttons show which was right as in EX-11, and **Continue** marks the next place. |
| DIA-11 | At the end, the card shows how it went, the whole diagram with each mistake marked by a cross next to its label, and the note. It is rated by its mistakes and recorded as in EX-12 and EX-13. |
| DIA-12 | For screen readers, each place asked for has a number, in the feed's order: "place 2" in the list of DIA-6. The question names the marked place and its arrows, such as "What belongs in place 2? CDN to place 2: only what it doesn't have. Place 2 to App server 1. Place 2 to App server 2.", and for a text on an arrow "What belongs in place 3? Arrow 3, Client to Server." After an answer they hear "Right" or "Not quite" with the label, and then the next question. In the list at the end, a label that went wrong is followed by "Wrong", the first time it is named. |
| DIA-13 | On the card, the diagram stands on the left and takes three fifths of the width. On the right stand the question, the buttons and **Continue**; at the end how it went and the note; and on the flip card the note. The right side stays in view while a high diagram scrolls. The focus moves without scrolling the page, and when a place is marked that isn't in view, the app scrolls to it. After a wrong choice, **Continue** is brought into view. Where the card has no room for both, such as in a narrow window or at 400%, the right side stands below the diagram. |

**Why choosing and not typing (DIA-9):** the exercise asks where a thing belongs, not how it is spelled.
What a thing is called is asked by its concept ([Exercises](./exercises.md#typing-commands-and-terms)).

**Why alphabetical (DIA-9):** the buttons keep their order from place to place, so they are found quickly, and the order says nothing about the places.

**Why at least 3 labels (FEED-19):** the last place always goes right, because one label is left.
With two labels, nobody could make the two mistakes that count as **Again**.

**Why a label that has its place leaves the buttons:** it is in the diagram then, and fewer buttons show how much is left.

**Why beside and not below (DIA-13):** the question is about a place in the diagram, so the user looks from one to the other all the time.
The diagram keeps its place and size from the question to the result, so only what changed moves.

## In Search and in updates

- The chosen search result, and an item opened from the list of its source ([Sources](./sources.md#an-opened-item)), show the whole diagram with its note below it. [Search](./search.md) finds it by its title, its boxes and the texts on its arrows.
- The changes view shows its boxes and arrows in words, before and after (UPD-8).

## How the rules are checked

- Unit tests in `packages/feed` check valid and invalid diagrams (FEED-19 to FEED-21), places that look the same included, their revisions, and the rows of flows with branches, skipped rows and circles (DIA-2).
- Unit tests of the app check the lines of text and the sizes (DIA-5), that no two texts on arrows overlap and nothing leaves the drawing, also at its least width (DIA-1, DIA-3), the labels asked for and their parts (DIA-7), the ratings (DIA-11), and what screen readers get (DIA-6, DIA-12). An end-to-end test checks that the marked place and the buttons are in view with the highest diagram in a low window (DIA-13).
- Stories show each type in both themes, in each state of the exercise, the widest and the highest one included.
- The end-to-end test that learns one item of each kind over two days also learns a diagram.

## Trade-offs

- **Only two types.** Mind maps, class diagrams and charts don't fit. A mind map can often be a list with details.
- **The author doesn't decide the look.** There are no colors, shapes or positions, so a diagram can't be made prettier than the app draws it.
- **The last place has one label left.** It is still selected by hand, so every place works the same, but it says nothing about what the user knows.

## Not chosen

| Option | Why not |
| --- | --- |
| Mermaid in the app | Its full library is several times larger than the rest of the app, it draws wide diagrams that shrink until nobody can read them, and hiding a label would mean changing its finished SVG. An agent can turn a Mermaid flow into this kind ([Draw diagrams](../guide/authors/draw-diagrams.md)). |
| SVG from the feed | It can contain scripts and load other files, and its labels can't be told from its other text. |
| Pictures with hidden areas | Someone has to mark each area by its position, which language models do badly, and a picture needs an upload. It is the way to learn anatomy or maps and can become a kind of its own. |
| Dragging a label to its place | It is hard with a keyboard and for screen readers, and slower than a click. |
| Hiding one label at a time and showing the others | The labels next to it usually give it away. |
