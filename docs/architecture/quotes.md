---
type: Explanation
title: Quotes
description: The ways a book or podcast quote comes back - to read, to guess where it is from, or to fill in its key phrase - and how its clip plays.
status: draft
tags: [architecture, quotes, exercises, media]
---

# Quotes

Quotes come back now and then, a few each day.
Which ones, and how the user's feedback changes that, is described in [Resurfacing](./scheduling.md#resurfacing).
This page describes what a quote's card asks before it shows everything, and how a podcast's clip plays.

The fields are described in [Feed format](./feed-format.md#quote).
Everything on this page runs on the device, offline.

## The ways a quote comes back

| Way | Shows | Asks |
| --- | --- | --- |
| Read | The whole quote | Nothing |
| Guess | The quote without the book or episode | "Which book is this from?" with up to four choices |
| Phrase | The quote with a gap | "What is missing?" with a text field |

| ID | Rule |
| --- | --- |
| QUO-1 | A quote that has no feedback yet comes to read, and so does a quote a lesson practises. After that, each time it is drawn, its way is drawn from those that fit it, each equally likely. A quote that has changed since its last feedback counts as one without. The draw uses the quote's skill ID and the number of its feedback since it last changed, like a word's (VOC-6), so it is the same all day and on every device that has the same events. |
| QUO-2 | A quote can be guessed when at least two other works of the same type, books or podcasts, have quotes in the user's sources, and when the quote doesn't name its own work: its text holds neither the work's title, also without a subtitle, nor its author, also by the last name alone, compared as in EX-5. |
| QUO-3 | A quote can have a gap when it has a `phrase`, the app finds it in the text it shows, and the work's title and author, which stand below the gap, don't hold it. |
| QUO-4 | Until the user has answered, nothing on the screen gives the answer away. In both ways the source's title is hidden on the card and in the header of a session of one source (HOME-23). The note, **Open in source** and **Play** are missing. When guessing, so is the work. Links in the quote lose their address. In the way with a gap, the work shows. |
| QUO-5 | To guess, the user selects one of the works: the right one and up to three others, drawn at random with the same numbers as in QUO-1, one below the other in alphabetical order. Works with the same title are one work. A podcast asks "Which episode is this from?". |
| QUO-6 | For the gap, the user types what is missing, with **I don't know** and **Check**, which work as in VOC-9. The answer is right when it equals the `phrase`, compared as in EX-7. |
| QUO-7 | After the answer, the card shows the whole quote as when it comes to read. Above it stands "Right", or "Not quite" with what the user chose or typed; after **I don't know** there is no verdict. In a quote that had a gap, the phrase is marked. Screen readers hear how it went, and the right work or the whole quote, with the focus on **Fine**. |
| QUO-8 | Then **Less often**, **Fine** and **More often** end the card as always (RES-6). Whether the answer was right is not recorded and changes nothing: not how often the quote comes back, and no statistic. |

**Why nothing is recorded (QUO-8):** a quote is there to be met again, not to be tested on.
The question makes the user think about it for a moment before reading on, and that is all it is for.

**Why the first time is to read (QUO-1):** nobody can guess where a quote is from that they have never seen. The same goes for a text that was replaced.

**Why at least two others (QUO-2):** with one other book, the answer is a coin toss.

## Clips

A quote can have a sound: the moment of the podcast in which it is said.

| ID | Rule |
| --- | --- |
| QUO-9 | A quote whose clip is on the device has **Play the clip** wherever the whole quote shows: on its card, once it is answered, in a lesson, and in an opened search result or item of a source's list ([Sources](./sources.md#an-opened-item)). It plays only when the user selects it. |
| QUO-10 | While a clip plays, the button is **Stop**. Another sound stops it (VOC-17), and so does leaving the card or whatever else pauses it, such as a key of the keyboard. Playing it again starts from the beginning. |
| QUO-11 | A quote whose clip isn't on the device yet comes without the button (MEDIA-10). The clips of today's quotes are among the first files a device downloads (MEDIA-14). |

**Why a button and not at once:** a clip can be minutes long, and a session is often somewhere quiet.
The quote itself is the clip's text, so nobody needs to hear it.

## How the rules are checked

- Unit tests in `packages/feed` check valid and invalid phrases and clips (FEED-22), and that a quote without them keeps the revision it had.
- Unit tests of the app check which ways fit a quote and their draw (QUO-1 to QUO-3), what the card hides before the answer (QUO-4), the works to choose from (QUO-5), each answer (QUO-6, QUO-7), that only the feedback is recorded (QUO-8) and when a clip's button shows, plays and stops (QUO-9 to QUO-11).
- Stories show each way before and after the answer, in both themes. A test of a session of one source checks that wrong choices can still come from other sources (QUO-2, QUO-5), and that the source title is hidden until the answer (QUO-4, HOME-23).
- An end-to-end test uploads quotes with a clip as a repository does, answers both questions offline, plays and stops the clip, and checks that the account gets only the feedback.

## Trade-offs

- **A right answer brings no reward.** Someone who wants to know a quote by heart turns it into a `concept` or a `list`.
- **Guessing needs several works.** A user with quotes from one book only reads them, or fills in their phrases.

## Not chosen

| Option | Why not |
| --- | --- |
| Rating a quote like a card | It would come back by how well it is known, so the best known quotes would disappear. |
| Works from other users or a list of famous books | They need a request or data in the app, and a book the user has never read is easy to rule out. |
| A gap chosen by the app | The app can't tell which words matter. An agent or the author can. |
| Playing from a podcast's own address, at a timestamp | It needs a connection, tells the podcast's host when someone learns, and breaks when the episode moves (MEDIA-9). |
