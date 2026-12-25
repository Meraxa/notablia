---
type: How-to
title: Build a vocabulary list
description: Keep your words as tables in a private repository, let an agent set it up, import lists and add words, and build the file you add in notablia.
status: draft
tags: [guide, authors, vocabulary, agents]
---

# Build a vocabulary list

Your vocabulary list is a set of tables in a git repository, one table per topic.
A small tool turns them into a file that you add in notablia, where the words come back in both directions ([Vocabulary](../content/vocabulary.md)).

You need a coding agent, such as Claude Code, with the `notablia-feed` skill ([Write with your agent](./write-with-your-agent.md#install-the-skill)), and [Node](https://nodejs.org/) 24 or newer.

## Set up the repository

Make the repository private if your words come from someone else's course: its sentences usually may not be published.

Ask your agent in an empty repository:

> Set up a notablia vocabulary list here, for English words with German translations.

It creates:

| File | Holds |
| --- | --- |
| `source.json` | The list's title and description, and its two languages |
| `words/` | Your tables, one file per topic, such as `words/kitchen.csv` |
| `vocabulary.mjs` | The tool that checks the tables and builds the file for notablia |

## The tables

Each table is a CSV file, which any spreadsheet program opens:

| id | word | translation | accept | example | exampleTranslation | note |
| --- | --- | --- | --- | --- | --- | --- |
| `kitchen/board-game` | board game | Brettspiel | | Do you know this board game? | Kennst du dieses Brettspiel? | |
| `kitchen/colour` | colour | Farbe | color | | | British spelling |
| | thorough | gründlich | | | | |

- **`word` and `translation`** are all a word needs. Everything else can stay empty, and a column you don't use can be left out.
- **`id` stays empty for a new word.** The tool fills it in. Never change an ID: your progress belongs to it, so you can correct a word at any time without losing what you learned.
- **`accept`** holds other spellings that count as right when you type the word, separated by `|`.
- **`note`** is for anything worth knowing, such as "an irregular verb: ran, run".

Write one thing per row.
Two meanings of a word, such as "bank" for "Bank" and "Ufer", are two rows.

New words come up in the order of the tables, sorted by file name, and of the rows in each.

If you save a table with a spreadsheet program, choose CSV in UTF-8.
Commas and semicolons between the columns both work.

A word can have a sound too, as a file in the folder `sounds/` ([Add sounds to a vocabulary list](./upload-from-a-repository.md#add-sounds-to-a-vocabulary-list)).
Sounds reach notablia only when the repository uploads its list.

## Import a list you already have

Give the file to your agent, whatever its format: an export from another app, a spreadsheet, a text file.

> Import `my-words.xlsx` into my vocabulary list. Keep the IDs, and leave out rows that are exactly the same.

A long list doesn't have to be sorted by topic.
In one table in random order, similar words don't come up together, which makes them easier to tell apart.

## Add words with your agent

- **Single words:** "Add these words: to rummage, sluggish, by and large."
- **A sentence:** "Take the words worth learning from this sentence: …"
- **A topic:** "Add 30 words for a job interview."

The agent looks for words you already have, fills in the translation, writes an example sentence and adds a note where one helps.
Look through its changes in git before you commit them, because an agent can get a translation wrong.

## Build the file and add it

1. Run the tool in the repository:

   ```bash
   node vocabulary.mjs
   ```

   It checks every table, fills in missing IDs and writes `learn.json`.
   If something is wrong, it names the table and the row and writes nothing.
2. Commit the tables. `learn.json` doesn't belong in git, because the tool can always build it again.
3. The first time, add the file in notablia: on **Sources**, select **Add a source**, then **Choose a file** ([Add a source from a file](../sources/add-from-a-file.md)).
4. After a change, open the list on **Sources** and select **Update from a file**.
   notablia shows which words are new, changed or removed before you accept them.

Or let the repository upload the list by itself (see [Upload a source from a private repository](./upload-from-a-repository.md)).

## Limits

A list holds at most 10,000 words, and its file at most 5 MB.
Split a bigger one into two repositories.

How the tool works in detail is described in [Vocabulary](../../architecture/vocabulary.md#the-vocabulary-repository).
