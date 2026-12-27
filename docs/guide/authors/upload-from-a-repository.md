---
type: How-to
title: Upload a source from a private repository
description: Let your private repository send its words and their sounds to notablia each time you change them.
status: draft
tags: [guide, authors, uploads]
---

# Upload a source from a private repository

Your private repository can send its content to notablia by itself: you push a change, and a minute later your devices have it.
Nothing is published. Only you can see the source and its sounds.

This works for a [vocabulary list](./build-a-vocabulary-list.md), and for any other repository that builds a `learn.json`.

## Before you start

- The repository builds a `learn.json`.
- The file `upload.mjs` from the [`notablia-feed` skill](./write-with-your-agent.md#install-the-skill) lies next to it. Your agent can copy it there.

## Let GitHub upload it

1. In notablia, select the button with your initial at the top right, then **Agents and repositories**. Under **Access tokens**, select **Create a token** ([Add content with an agent](./add-content-with-an-agent.md)).
   Choose **1 year**, and copy the token.
2. Save the token as a secret of the repository: on GitHub, open **Settings**, **Secrets and variables**, **Actions**, select **New repository secret**, name it `NOTABLIA_TOKEN` and paste the token.
   With a terminal, copy the command under **GitHub** below your new token instead, and run it in the repository.
3. Add the file `.github/workflows/upload.yml`. It is part of the skill too:

   ```yaml
   name: Upload to notablia
   on:
     push:
       branches: [main]
     workflow_dispatch:
   # One upload at a time, each to its end.
   concurrency: upload-to-notablia
   permissions:
     contents: write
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
         - name: Commit the IDs of new words and notablia.json
           run: |
             git add words notablia.json
             git diff --cached --quiet && exit 0
             git config user.name "github-actions[bot]"
             git config user.email "41898282+github-actions[bot]@users.noreply.github.com"
             git commit -m "Name new words and the notablia source"
             git push
   ```

   In a repository without a vocabulary list, replace `node vocabulary.mjs` with what builds your `learn.json`, and leave `words` out of `git add`.
4. Push it. The first upload runs at once, and so does one with each push after that.

With thousands of sounds, the first upload takes a few minutes.
After that, only new files are sent.

The workflow commits two things for you: the IDs of new words, and the file `notablia.json`, which says which source the repository belongs to.
So you can also add a word on GitHub's website, without running anything.
Pull before you go on working on your computer.

### A list you already have in notablia

If you added the list from a file before, the first upload continues it, and your progress stays.
It finds it by its title: `title` in `source.json` has to be the same as in notablia.

If several of your sources have this title, the upload stops and lists them with their IDs.
Name the right one in `notablia.json`, and commit it:

```json
{ "source": "<the source's ID>" }
```

## Upload from your computer

With [Node](https://nodejs.org/) 24 or newer, the same works without GitHub:

```bash
node vocabulary.mjs
NOTABLIA_TOKEN=notablia_… node upload.mjs
```

Here, `upload.mjs` asks before it continues a source you already have.
Commit `notablia.json` afterwards.

## Add sounds to a vocabulary list

A word has a sound when the folder `sounds/` holds a file with the word's ID as its name:

| ID | File |
| --- | --- |
| `kitchen/board-game` | `sounds/kitchen/board-game.mp3` |

MP3, M4A, Ogg and WebM files work, up to 4 MB each and 300 MB together.

For words without a recording, `node vocabulary.mjs --sounds` makes one with a generated voice.
It uses Amazon Polly through the [AWS CLI](https://aws.amazon.com/cli/), so you need an AWS account; a thousand words cost less than a euro.
It says how many sounds and characters it would make, and asks before it does.

English words get an American voice.
For another one, or another language, name one of [Polly's voices](https://docs.aws.amazon.com/polly/latest/dg/available-voices.html) in `source.json`, such as `"voice": "Amy"` for British English.
The most natural, "generative" voices are only in some regions, such as Frankfurt:

```bash
AWS_REGION=eu-central-1 node vocabulary.mjs --sounds
```

Commit the new files, and the next upload sends them.

What you can do with sounds is described in [Listen to words and say them](../content/listen-and-speak.md).
Pictures work the same way: see [Add pictures](./add-pictures.md).

## What you see in notablia

Open the source's card in **Library**. Its panel says "Uploaded by your repository on 26 December."
**Update automatically** is on, so a change counts from your next session, and your progress stays with every word.

![The English vocabulary panel over the home page: its upload date and item count, Update automatically switched on, and Export, Pause and Remove](./images/source-repository.png)

To look at changes before they count, switch **Update automatically** off.
Each upload then waits under **Updates** ([Keep your content up to date](../sources/content-updates.md)).

From the first upload on, change the content only in the repository: **Update from a file** is gone, and an agent can't change the source in notablia.

**Remove** deletes the source with your progress for good, as for a source from a file ([Add a source from a file](../sources/add-from-a-file.md#remove-it-for-good)).
**Export** saves its content as a file first.

## If an upload fails

| Message | What to do |
| --- | --- |
| "Your notablia access token is missing, expired or revoked." | Create a new token and save it as the secret again. |
| "This feed has errors, so notablia can't store it." | Correct the item it names, and push again. |
| "sounds/kitchen/board-game.mp3 is missing." | Commit the file, or build `learn.json` again. |
| "You have 2 sources "English vocabulary"." | Name the right one in `notablia.json` ([A list you already have in notablia](#a-list-you-already-have-in-notablia)). |
| "None of your sources has this ID." | You removed the source in notablia. Delete `notablia.json`, and the next upload adds it again. |
| "Something else than notablia answered." | Your network blocks notablia, as some companies do with new websites. Let GitHub upload it. |

Until an upload succeeds, you keep learning the version you have.

How uploads work inside is described in [Uploads](../../architecture/uploads.md).
