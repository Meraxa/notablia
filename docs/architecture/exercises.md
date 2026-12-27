---
type: Explanation
title: Exercises
description: How concepts, commands, lists and comparisons are practised - a flip card first, then naming, typing, ordering and choosing, how answers are compared, and how notablia rates them.
status: draft
tags: [architecture, exercises, scheduling]
---

# Exercises

Notes hold more than terms with an explanation: commands to type, lists in an order, two things that are easily mixed up.
Each of these is a kind of its own ([Item kinds](./item-kinds.md)), and its exercises come from its kind, never from the author ([Vision](../vision.md#exercises)).
This page describes how concepts, commands, lists and comparisons are practised. [Diagrams](./diagrams.md) does the same for diagrams, [Vocabulary](./vocabulary.md) for words, and [Resurfacing](./scheduling.md#resurfacing) for quotes.

Everything on this page runs on the device, offline.

## Which exercise comes

| Kind | Flip card | Later also |
| --- | --- | --- |
| Concept | The term, then its explanation | **Name it:** the explanation, and the user types the term |
| Command | What it does, then the command | **Type it:** the user types the command |
| List with an order | Its title, then the list | **Put in order** |
| List whose entries have details | Its title, then the list | **Match:** a detail, and the user chooses its entry |
| Comparison | Its title, then a table of its sides | **Match:** a statement, and the user chooses its side |

| ID | Rule |
| --- | --- |
| EX-1 | Each of these items has one skill, `recall`, and so one card, whatever the exercise. |
| EX-2 | An item that has never been rated, or was started over (UPD-11), comes as a flip card, and so does an item a lesson practises. After that, each time it comes up, its exercise is drawn from those that fit it, each equally likely. A command is then always typed. The draw uses the skill's ID and the number of its ratings since it was last new, like a word's (VOC-6). |
| EX-3 | A flip card shows the source's title and the item's front: a concept's `term`, a command's `task`, a list's or a comparison's `title`. Turned over, it adds the rest with **Open in source**, and the user rates it (SCH-1). |
| EX-4 | A concept can be named when its term, without what stands in parentheses, has at most 3 words and 40 characters and at least 2 letters or digits, and when its explanation still has 3 words without its names (EX-5). A list can be put in order when it is `ordered`, and matched when all its entries have a `detail`. A list with neither only has its flip card. |

**Why a flip card first:** nobody can order a list they have never seen.

**Why one card:** all exercises of an item test the same knowledge.
A card for each of them would bring every item back several times as often.

## Typing: commands and terms

| ID | Rule |
| --- | --- |
| EX-5 | The card shows the task, or the concept's explanation with the term taken out: every place where it, an entry of `accept` or what the term has in parentheses stands as whole words shows "…", compared as in EX-7 and also with an "s" at the end. Signs that belong to the term go with it, as in ".NET". Links in it lose their address, which often names the term. A concept's picture shows only after the card is turned over, because it can give the term away. Below is a text field, "Type the command" or "What is it called?", with **I don't know** and **Check**, which work as in VOC-9. The field for a command uses the font for code, and takes one without letters, such as `!!`. |
| EX-6 | A typed command is right when it equals `command` or an entry of `accept` after both are prepared: spaces at the ends and a leading `$` with its space removed, and runs of spaces joined. Capitals count. Single and double quotation marks are the same when the text between them has no `$`, backtick, `\` or `!`; curly ones, which phones like to type, count as straight ones. A placeholder in the item is `<`, a name of letters, digits, spaces, `-` and `_` that starts and ends with a letter or digit, and `>`, such as `<file>` or `<commit message>`. It stands for one or more characters without a space, or for a text in quotation marks, so `git restore notes.md` is right for `git restore <file>`, and `git commit -m "Fix it"` for `git commit -m "<message>"`. |
| EX-7 | A typed term is right when it equals `term` or an entry of `accept`, compared as in VOC-10 but without its rule for a leading article or "to", which needs a language. |
| EX-8 | A right answer is rated **Good**, and the card says "Right", as in VOC-11. **I don't know** is rated **Again**. Anything else isn't rated by notablia: the card turns over, shows "You typed" with the item's answer, asks "Is it the same?", and the user rates it. |

**Why the user rates an answer that differs (EX-8):** a command can often be written in several ways, and a term can have a name the author didn't think of.
Rating it **Again** would punish a right answer. For words, the list itself knows which others are right (VOC-12).

**Why the term is taken out (EX-5):** explanations usually begin with it: "gRPC is a framework for …".

## Ordering and choosing

| ID | Rule |
| --- | --- |
| EX-9 | An exercise asks for at most 5 entries of a list, or 6 statements of a comparison. A longer one is split into parts of nearly the same size: a list in the author's order, a comparison with each side's statements spread over the parts, so every part has some of each side (FEED-18). The parts take turns: an exercise asks for the part after the one it asked for last. That follows from the draws of the earlier ratings since the item was last new (EX-2), so nothing is stored for it. The card says which part it is: "Places 6 to 10 of 10" for an ordered list, otherwise "Part 2 of 2". |
| EX-10 | **Put in order** shows the part's entries as buttons in a drawn order, never the right one. The user selects them one after another, the first one first. A right one moves up into the list with its place. A wrong one stays, and the card says "Not yet. Something else comes before it." Details don't show until the end. |
| EX-11 | **Match** shows one text at a time, a detail or a statement, in a drawn order, and the entries of the part or the sides as buttons. A right choice shows the next text at once, and screen readers hear "Right" and then the text. After a wrong one, the card shows which one is right, and **Continue** goes on. |
| EX-12 | At the end, the card shows how it went, "No mistakes", "1 mistake" or "3 mistakes", and the part that was asked with its details or sides, each mistake marked with an icon and "Wrong" for screen readers. notablia rates it: **Good** without a mistake, **Hard** with one, **Again** with more. Several wrong tries for the same place or text are one mistake. Below stands when the card comes back, and **Continue** shows the next one. |
| EX-13 | The rating is recorded with the last answer (SCH-15), also while a wrong one still shows what was right, and a card left halfway isn't rated. The second tap of a double one doesn't count. Every button works with the keyboard, and screen readers hear each result. |

**Why the quotation marks matter (EX-6):** a shell replaces `$1` between double ones and not between single ones, so `awk "{print $1}"` is another command than `awk '{print $1}'`.

**Why parts (EX-9):** ten entries to sort are too much at once, and one slip among ten would say little.

**Why only the part (EX-12):** a list of ten with its details is higher than the window, and the result would scroll out of sight.
The flip card and Search show all of it.

**Why one mistake is Hard (EX-12):** most of it was there.
**Again** would start a list over that the user nearly knows.

## How the rules are checked

- Unit tests in `packages/feed` check each new kind's items, their limits and their revisions.
- Unit tests of the app check the draw and which exercises fit (EX-1, EX-2, EX-4), the comparison with a table of cases, placeholders and quotation marks included (EX-6, EX-7), the term taken out of its explanation (EX-5), the parts of a long list (EX-9), and the ratings with none, one and more mistakes (EX-8, EX-12). Stories show every exercise in each state.
- An end-to-end test learns one item of each kind over two days in a production build, the second day offline.

## Trade-offs

- **An easier exercise rates the same card.** Choosing from five entries is easier than recalling the list, so FSRS sees more scatter than with flip cards alone.
- **A long list needs several reviews to be asked in full.** Its flip card, which also comes up now and then, shows all of it.
- **A typed term is a different question** from its flip card: naming a thing isn't explaining it. Both count for the same card, because a concept is only known when both work.

## Not chosen

| Option | Why not |
| --- | --- |
| Multiple choice for concepts in sessions | Picking is easier than recalling, and wrong options drawn from other items are often silly or right too. In lessons, where an author writes the options and explains each one, it is worth its own kind of step ([Courses and lessons](./courses.md)). |
| Dragging entries into order | It is hard with one thumb, with a keyboard and for screen readers. |
| Running a typed command | It would need a computer behind the app, and some commands delete things. |
| Every entry of a list as an item of its own | The order and the whole would be lost, and a list of ten would be ten new items. |
| Authors choosing the exercise | Exercises come from the kind, so sessions stay the same everywhere ([Vision](../vision.md#exercises)). |
