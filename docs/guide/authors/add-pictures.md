---
type: How-to
title: Add pictures
description: Give words, concepts and lessons a picture, at the right size, and upload it with your source.
status: draft
tags: [guide, authors, pictures]
x-notablia-planned: M11a
---

# Add pictures

Pictures reach notablia with an upload, like sounds: see [Upload a source from a private repository](./upload-from-a-repository.md).
A file you add in the app can't bring any, and neither can a feed at an address yet.

## In a vocabulary list

Put a file with the word's ID as its name into the folder `images/`:

| ID | File |
| --- | --- |
| `kitchen/board-game` | `images/kitchen/board-game.webp` |

Choose a picture that shows what the word means: notablia shows it with the translation.
A picture that contains the word itself would give the answer away.
If the translation could mean several things, don't leave it to the picture: write "Bank (Geld)", because not everyone sees it.

Push the change, and GitHub uploads the pictures with the list.
From your computer, run `node vocabulary.mjs` and then `node upload.mjs`.

A repository you set up earlier has older copies of the two tools, which leave pictures out.
Replace them with those of the newest [`notablia-feed` skill](./write-with-your-agent.md#install-the-skill) first.

## In a course or another source

Ask your agent for pictures when you ask for the course:

> Write a notablia course on Hokusai's prints, with a picture of each print, and upload it.

The agent writes the course into a folder on your computer, with the pictures next to it, and uploads it with `node upload.mjs --review`, which is part of the skill too.
It needs an [access token](./add-content-with-an-agent.md) for that.
Like everything an agent writes, the course waits in notablia until you add it, and each change until you accept it.
From then on, the folder is where the course is changed.

In `learn.json`, a concept has its picture in `image`, and so does a text in a lesson:

```json
{
  "id": "great-wave",
  "kind": "concept",
  "policy": "memorize",
  "term": "The Great Wave off Kanagawa",
  "body": "Hokusai's best-known print, from the series *Thirty-Six Views of Mount Fuji*.",
  "image": {
    "src": "images/great-wave.webp",
    "sha256": "9f2c41…",
    "alt": "A huge wave with claws of foam towers over three boats, with Mount Fuji small in the distance."
  }
}
```

- **`src`** is the file's path next to `learn.json`.
- **`sha256`** is the file's fingerprint, such as `sha256sum` prints it.
- **`alt`** describes the picture for people who can't see it, and stands in its place until it has loaded. A word's picture has none, because the translation already says it.

Use only pictures you may use, and name where they come from in the source's `credits` ([Feed format](../../architecture/feed-format.md#format-1)).

## Keep them small

Every picture is kept on every device, so its size matters more than its sharpness.

| | |
| --- | --- |
| **Formats** | WebP, AVIF, JPEG or PNG. WebP and AVIF are the smallest. |
| **Size for a word** | About 320 pixels wide: 10 to 20 KB |
| **Size for a concept or a lesson** | About 800 pixels wide: 50 to 100 KB |
| **Limits** | 2 MB per picture, and 300 MB for all sounds and pictures of a source |

With [ffmpeg](https://ffmpeg.org/), this makes a small WebP of a photo:

```bash
ffmpeg -i photo.png -vf "scale=320:320:force_original_aspect_ratio=decrease" board-game.webp
```

For a whole folder, ask your agent.
If your pictures are larger than 100 KB on average, `vocabulary.mjs` tells you.

What learners see is described in [Pictures](../content/pictures.md).
