---
type: How-to
title: Upload a source from a private repository
description: Let your private repository send its words and their sounds to notablia each time you change them.
status: draft
tags: [guide, authors, uploads]
x-notablia-planned: M10b
---

# Upload a source from a private repository

Your private repository can send its content to notablia by itself: you push a change, and a minute later your devices have it.
Nothing is published. Only you can see the source and its sounds.

This works for a [vocabulary list](./build-a-vocabulary-list.md), and for any other repository that builds a `learn.json`.

## Before you start

- The repository builds a `learn.json`.
- The file `upload.mjs` from the [`notablia-feed` skill](./write-with-your-agent.md#install-the-skill) lies next to it. Your agent can copy it there.
- You have [Node](https://nodejs.org/) 24 or newer.

## Upload for the first time

1. In notablia, open **Account** and select **Create a token** under **Access tokens** ([Add content with an agent](./add-content-with-an-agent.md)).
   Choose **1 year**, and copy the token.
2. In the repository, build the file and upload it:

   ```bash
   node vocabulary.mjs
   NOTABLIA_TOKEN=notablia_… node upload.mjs
   ```

3. If you added the list from a file before, `upload.mjs` finds it and asks whether to update it.
   Answer yes, and your progress stays.
4. Commit the new file `notablia.json`. It says which source the repository belongs to.

With thousands of sounds, the first upload takes a few minutes.
After that, only new files are sent.

## Upload with every change

Let GitHub run the upload each time you push:

1. Save the token as a secret of the repository, and paste it when you are asked:

   ```bash
   gh secret set NOTABLIA_TOKEN
   ```

2. Add the file `.github/workflows/upload.yml`:

   ```yaml
   name: Upload to notablia
   on:
     push:
       branches: [main]
   jobs:
     upload:
       runs-on: ubuntu-latest
       steps:
         - uses: actions/checkout@v7
         - uses: actions/setup-node@v7
           with:
             node-version: 24
         - run: node vocabulary.mjs
         - run: node upload.mjs
           env:
             NOTABLIA_TOKEN: ${{ secrets.NOTABLIA_TOKEN }}
   ```

Run `node vocabulary.mjs` yourself before you commit new words: it gives them their IDs, which belong in git.

## Add sounds to a vocabulary list

A word has a sound when the folder `sounds/` holds a file with the word's ID as its name:

| ID | File |
| --- | --- |
| `kitchen/board-game` | `sounds/kitchen/board-game.mp3` |

MP3, M4A, Ogg and WebM files work, up to 4 MB each and 200 MB together.

For words without a recording, `node vocabulary.mjs --sounds` makes one with a generated voice.
It uses Amazon Polly through the [AWS CLI](https://aws.amazon.com/cli/), so you need an AWS account; a thousand words cost less than a euro.
The voice is named in `source.json`.

What you can do with sounds is described in [Listen to words and say them](../content/listen-and-speak.md).

## What you see in notablia

The source's screen says "Uploaded by your repository on 25 December."
**Update automatically** is on, so a change counts from your next session, and your progress stays with every word.

To look at changes before they count, switch **Update automatically** off.
Each upload then waits under **Updates** ([Keep your content up to date](../sources/content-updates.md)).

From the first upload on, change the content only in the repository: **Update from a file** is gone, and an agent can't change the source in notablia.

**Remove** deletes the source with your progress for good, as for a source from a file ([Add a source from a file](../sources/add-from-a-file.md#remove-it-for-good)).
**Export** saves its content as a file first.

You can see it in the [source prototype](../../prototypes/M10b/source.html).

## If an upload fails

| Message | What to do |
| --- | --- |
| "Your notablia access token is missing, expired or revoked." | Create a new token and save it as the secret again. |
| "This feed has errors, so notablia can't store it." | Correct the item it names, and push again. |
| "sounds/kitchen/board-game.mp3 is missing." | Commit the file, or build `learn.json` again. |
| "Run upload.mjs once on your computer." | Follow the steps under [Upload for the first time](#upload-for-the-first-time), and commit `notablia.json`. |

Until an upload succeeds, you keep learning the version you have.

How uploads work inside is described in [Uploads](../../architecture/uploads.md).
