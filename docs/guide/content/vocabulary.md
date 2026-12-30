---
type: Explanation
title: Vocabulary
description: Words come back in both directions, to recall, type, hear or say, and never in both directions on the same day.
status: draft
tags: [guide, content, vocabulary]
---

# Vocabulary

Your words come up between your other cards. To learn just your vocabulary list, select **Learn** beside it in **Your cards** or in its panel in **Library**.
Words come back in both directions and in more than one way.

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

![A vocabulary card turned over in the session window: thorough, its translation gründlich, a bilingual example, a note and the four ratings](./images/word-flip.png)

### Type the word

1. Read the German word and type the English one.
2. Select **Check**, or press Enter. If you can't think of it, select **I don't know**.
3. notablia compares your answer and rates it for you: right is **Good**, wrong or **I don't know** is **Again**.
   It shows the word, and what you typed if it was wrong.
4. Select **Continue**, or press Enter again.

![A vocabulary card in the session window: Brettspiel, a Type it in English field, I don't know and Check](./images/word-type.png)

![The Brettspiel card after a wrong answer: Not quite, the typed answer, the translation board game, an example, the review interval and Continue](./images/word-wrong.png)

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

![The Fehler card after typing fault: feedback accepts it as another right answer and gives m as the first letter of the word asked for](./images/word-other.png)

You never have to type whole sentences and long phrases, because there are too many right ways to write them.

## How many new words a day

Each direction counts as one new item. **New items per day** is shared across all your sources (see [Settings](../account/settings.md)).
At 10 a day, a list of 100 words takes about 20 days to start in both directions if you use the whole limit for the list.

In a mixed session, sources take turns with new items, so a long list doesn't hold back a course you add later.
A session of just your list can use all the new items you have left for today.
When you're done, notablia can offer [**Learn 10 more new words**](../learning/run-a-session.md#learn-extra-new-items).
Even then, the two directions of a word never come up on the same day.

If you already know a word, don't rate it **Easy**: it would keep coming back.
Press Ctrl+Enter, on a Mac Cmd+Enter, or select **Never ask again** instead, and it never comes up again, in either direction ([Run a session](../learning/run-a-session.md#never-ask-again)).
A word you mark doesn't use up **New items per day**; the next new word takes its place.

Starting a long list, you can mark many words at once, such as all the numbers: [select them in the source's list](../sources/browse-items.md#mark-many-items-at-once).

## Look a word up

[Search](./reference-items.md) finds a word by the word itself, its translation, its example sentence and its note.
An opened word shows when each direction comes back, such as "English to German: Next review in 8 days".
**Never ask again** below it takes a word you know out of your sessions. A marked word says "Never asked again", with **Learn again** to bring it back.

![Search below the field on the home page: thorough selected in the results, with its translation, example sentence, note and review status for each direction beside the list](./images/word-search.png)

[Progress](../learning/statistics.md) counts a word as **known** once it is known in both directions.

## Where the words come from

You keep your list as tables in a repository of your own, and an agent helps you add words: see [Build a vocabulary list](../authors/build-a-vocabulary-list.md).

How words are scheduled and compared is described in [Vocabulary](../../architecture/vocabulary.md).
