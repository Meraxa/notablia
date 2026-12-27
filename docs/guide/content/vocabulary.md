---
type: Explanation
title: Vocabulary
description: Words come back in both directions, to recall, type, hear or say, and never in both directions on the same day.
status: draft
tags: [guide, content, vocabulary]
---

# Vocabulary

A vocabulary list is a source like any other: its words join your sessions, between your other cards.
What is different is how they come back: in both directions, and in more than one way.

## Two directions

Understanding a word when you read it is one thing, finding it when you need it is another.
notablia tracks the two separately:

| Direction | You see | You recall |
| --- | --- | --- |
| **English to German** | thorough | gründlich |
| **German to English** | gründlich | thorough |

- **Each direction has its own schedule.** A word you understand easily but never find yourself comes back often in one direction, and rarely in the other.
- **Which direction comes first is random,** so your sessions mix both.
- **The second direction follows on a later day,** and the two never come up on the same day. Otherwise one would give away the other.

The card says which direction it asks for.
The languages are those of your list: English and German here, but any two work.

## How a word comes back

The first time, a word comes as a flip card.
After that, notablia picks a way at random each time:

| Direction | Ways |
| --- | --- |
| English to German | Flip card, or listen to the word |
| German to English | Flip card, type the word, or say it |

Listening needs a sound in your list, and speaking a browser that recognizes speech: see [Listen to words and say them](./listen-and-speak.md).

### Flip cards

A flip card works as for any other item: recall the other side, select **Show answer**, and rate yourself with **Again**, **Hard**, **Good** or **Easy** (see [Answer exercises and rate yourself](../learning/answer-and-rate.md)).
Turned over, it also shows an example sentence and a note, if the list has them.
A word can also have a picture, which shows with its translation: see [Pictures](./pictures.md).

![A session with the card "thorough", from English to German, turned over: "gründlich", an example sentence in both languages and a note, above Again, Hard, Good and Easy](./images/word-flip.png)

### Type the word

1. Read the German word and type the English one.
2. Select **Check**, or press Enter. If you can't think of it, select **I don't know**.
3. notablia compares your answer and rates it for you: right is **Good**, wrong or **I don't know** is **Again**.
   It shows the word, and what you typed if it was wrong.
4. Select **Continue**, or press Enter again.

![A session with the card "Brettspiel", from German to English, a text field "Type it in English", and the buttons I don't know and Check](./images/word-type.png)

![The same card after a wrong answer: "Not quite", what was typed, the word "board game" with its example sentence, when it comes back, and Continue](./images/word-wrong.png)

What counts as right:

| You type | Counts as |
| --- | --- |
| Capital letters, accents or punctuation that differ | Right |
| "optimize" for "to optimize", or "a chef" for "chef" | Right |
| Another spelling that your list accepts, such as "color" for "colour" | Right |
| A spelling mistake | Wrong |
| Another word of your list with the same translation | Neither, see below |

Like every rating, it can't be undone.
If your finger slipped, the word simply comes back in a few minutes.

**When several words fit:** "Fehler" can be "mistake" or "fault".
If you type the one that wasn't asked for, notablia says that it is right too, tells you the first letter of the word it wants, and lets you try again.

![The card "Fehler" after typing "fault": a message says that it is right too, but another word is asked here, which starts with m](./images/word-other.png)

You never have to type whole sentences and long phrases, because there are too many right ways to write them.

## How many new words a day

Each direction counts as one new item, and **New items per day** limits them over all your sources (see [Settings](../account/settings.md)).
With 10 a day, a list of 100 words takes about 20 days to start.

If you learn from several sources, they take turns with new items, so a long list doesn't hold back a course you add later.

If you already know a word, rate it **Easy** when it comes up as a flip card.
It then stays away for about two months.

## Look a word up

[Search](./reference-items.md) finds a word by the word itself, its translation, its example sentence and its note.
An opened word shows when each direction comes back, such as "English to German: Next review in 8 days".

![Search with the opened word "thorough": its translation, example sentence and note, and one line for each direction](./images/word-search.png)

[Statistics](../learning/statistics.md) counts a word as **known** once it is known in both directions.

## Where the words come from

You keep your list as tables in a repository of your own, and an agent helps you add words: see [Build a vocabulary list](../authors/build-a-vocabulary-list.md).

How words are scheduled and compared is described in [Vocabulary](../../architecture/vocabulary.md).
