---
type: Explanation
title: Media
description: How items carry images and sounds - the media object in a feed, how each file gets into notablia's own storage, and how the app keeps them for learning offline.
status: draft
tags: [architecture, media, images, audio, s3, offline]
---

# Media

Items can carry images and sounds: the pronunciation of a word (M10b), a picture with a word, a concept or a lesson's text (M11a), and a podcast clip with its quote (M11d).
This page describes how a file gets from a source onto the device, for every kind at once.
Which kind has which media fields is decided with that kind ([Item kinds](./item-kinds.md)).

```mermaid
flowchart LR
    host["Source host"] -->|"copied once, checked by hash"| store["notablia's media storage (S3)"]
    repo["Private repository"] -->|"uploaded once, checked by hash"| store
    store -->|"many files in one answer"| app["App: files kept on the device"]
    app --> card["Card: image or sound from the device"]
```

## The media object

A media field holds a media object:

```json
{
  "clip": {
    "src": "media/deep-work-ep12.mp3",
    "sha256": "9f2c41…"
  }
}
```

| Field | Required | Meaning |
| --- | --- | --- |
| `src` | yes | Where notablia fetches the file: an `https` address, or a path relative to the feed's address. In a hosted feed, the path of the file in its repository, which only names it. |
| `sha256` | yes | The SHA-256 of the file's bytes, as 64 lowercase hex digits. |
| `alt` | for images | What the image shows, for people who can't see it. Plain text, at most 1,000 characters. A word's picture has no `alt`: it shows what the translation next to it says (VOC-29). |

The kind decides whether a field holds an image or a sound, so the object names no type.

## Rules

### In the feed

| ID | Rule |
| --- | --- |
| MEDIA-1 | Media belong to an item through the media fields of its kind. A media field holds one media object. It is a field of the item's content or, in a lesson, of a step; an error names it with its path, such as `items[3].sound` or `items[3].steps[0].image`. |
| MEDIA-2 | `src` is an `https` address or a relative path, resolved against the feed's address as a link in a web page would be. It may not lead elsewhere than `https` (SRC-2). |
| MEDIA-3 | An image is AVIF, WebP, PNG or JPEG, at most 2 MB. A sound is MP3, AAC (M4A) or Opus (in Ogg or WebM), at most 5 MB. notablia recognizes the type from the file's content, not from its name or the server's headers. |
| MEDIA-4 | A feed's media together are at most 300 MB, each distinct file counted once. A feed above it is refused as too big (SRC-17). |
| MEDIA-5 | A media object's `sha256` and an image's `alt` are part of the item's revision; `src` is not. Moving a file keeps the revision, and changing it makes a new one ([Revisions](./feed-format.md#revisions)). Feeds can share a revision and keep its file in different places, so the backend stores `media/<sha256>` as its `src`, and an export says so too (HOST-11). |

**Why 300 MB (MEDIA-4):** 6,000 words with a recording of 25 KB and a picture of 12 KB each take about 220 MB.
A device keeps them all, so the limit also protects its space.

**Why `sha256`:** the hash names the file.
A changed file at the same address can't change an item behind the user's back, a moved file isn't a change, and a file used by many items or feeds is stored once.

### Files of hosted feeds

| ID | Rule |
| --- | --- |
| MEDIA-13 | A private repository uploads its files before its feed (UP-6 to UP-8). A version of a hosted feed is stored only when notablia has each of its files from this user. A file the user adds, or an agent's write, can therefore keep the sounds and pictures of a source the user already has, but bring no new ones; it is refused with "items[3].sound: notablia doesn't have this file. Upload it from its repository." |

### Copying into notablia

Files of feeds at an address are copied from M9 on, when the first such feed has some.
Until then, the items of such a feed are learned without their media.

| ID | Rule |
| --- | --- |
| MEDIA-6 | After the backend stores a version, it copies the media files of the items it can learn that it doesn't have yet into notablia's media storage, in the background and several at once. Previewing and adding a source don't wait for it. |
| MEDIA-7 | A file is fetched under the feed rules (SRC-2, SRC-3), within 30 seconds, and stored only once its hash, type and size are checked (MEDIA-3). A file that can't be fetched or fails a check is recorded as failed for that version, with the reason, and the items that use it are learned without it, as while a file is still missing (MEDIA-10). The next read of the feed tries it again. |
| MEDIA-8 | A stored file is kept while an item revision the backend keeps uses it (DATA-7), and deleted after that. |

**Why in the background:** a vocabulary feed can carry thousands of sounds.
Copying them while the user waits for a preview would make adding a source as slow as the slowest file.
Each item waits for its own media on the device instead (MEDIA-10).

**Why a failed file doesn't refuse the version:** files are copied after the version is stored.
Authors catch broken media earlier, in their build: the source tooling checks every file's hash, type and size before it publishes ([Vision](../vision.md#content-sources)).

### On the device

| ID | Rule |
| --- | --- |
| MEDIA-9 | The app loads media only from notablia, never from a source's host. It asks the source function for the files its accepted versions use, with `POST /media` and up to 200 hashes. The function answers with as many of the first ones as fit into 4 MB, and names those it can't give. It gives only files the user has (UP-6), so nobody gets a file by naming its hash in a feed. |
| MEDIA-10 | The app keeps the media of every accepted version on the device. It downloads them after the items (DEV-5), without blocking items that have none. Its kind decides what happens until an item's media are there: a word comes without its sound (VOC-19) or its picture, a quote without its clip (QUO-11), and in a concept or a lesson the picture's `alt` stands in its place. An item that makes no sense without its media is left out of sessions. |
| MEDIA-14 | The app asks for one answer after the other (MEDIA-9): first for the sounds and pictures of today's quotes, of cards due within a week, of words with one direction still to learn (VOC-4), of each course's next lesson with the items it practises, and of the next 100 new items, then the rest in feed order. The first group passes over marked items (SCH-26). On a mobile connection, or when the browser asks to save data, it downloads only the first group. What comes next is decided anew before each answer, so a source added meanwhile gets its turn, and a new device waits for the account's cards first (SYNC-9). An interrupted download goes on at the next start. The source's panel says "1,240 of 12,030 sounds and pictures are on this device. The rest follow over Wi-Fi." until all are there, and without the second sentence when no mobile connection holds them back. A source with only sounds or only pictures names only those. |
| MEDIA-15 | When the device has no room for a file, the app stops downloading files until its next start and keeps those it has. The source's panel then says "1,240 of 12,030 sounds and pictures are on this device. There's no room for the rest." |
| MEDIA-11 | Media no accepted version uses any more are deleted from the device with the next download. Signing out deletes them all (ACC-10). |
| MEDIA-12 | The app shows images and plays sounds only from the files on the device. The page's policy (APP-9) allows no other address for images and sounds. |
| MEDIA-16 | A picture is shown whole: never cropped, never larger than its file, and at most as wide as its card. It is at most 12rem high with a word, 6rem on a typing card (VOC-30), and 20rem in a concept or a lesson. The app reads it before it shows the card, so nothing on the card moves when it appears. |

**Why the files aren't in the local database:** they are by far the largest data on the device, and a full disk is bad for a database.
When files stored in IndexedDB fill a disk to the last byte, Chromium drops the whole database with the next write, answers that aren't saved to the account yet included.
In Cache Storage, it refuses the next file while a little space is left, so answers can still be stored.
Both were tried several times on small disks, with the same result each time.

**Why many files in one answer (MEDIA-9):** a list has thousands of small sounds.
On a slow connection, one request for each would take far longer than sending their bytes together.

**Why copy at all:** loading files from each source's host would need a page policy that allows any host, and the session token sits in the page (APP-9).
Files would also break when a host goes away, wouldn't work offline, and would let every host see when someone learns.

## Who prepares media

notablia never converts, resizes or cuts media.
The source's build prepares every file: it converts photos, cuts the clip from a podcast episode, generates the sound of a word.
This follows the vision's rule that adapters live at the edge ([Vision](../vision.md#the-big-picture)), and it keeps the backend small and its costs predictable.

Hosted sources receive their media from an upload ([Uploads](./uploads.md)), into the same storage and under the same checks.
An agent that writes a source with pictures does the same: it writes the feed and its files into a folder and runs the upload tool, which works for any feed (UP-1), so that the source waits for the user's review (UP-13).
The [MCP server](./mcp-server.md) takes no files, because they would go through the agent's context as text.

## Storage

- An S3 bucket in the `NotabliaSources` stack, next to the source function that fills it, holds every file under `media/<sha256>`, encrypted by S3, with all public access blocked. The production and preview backends have a bucket each. In the preview bucket, each backend branch keeps its files below its own host, `<host>/media/<sha256>`, because its database doesn't know the others' files; they are deleted after 30 days, since a branch goes without a cleanup. For the local stack, the local source server keeps the files in the folder `infra/node_modules/.cache/notablia-media`.
- The backend records each file and the item revisions that use it ([Data model](./data-model.md#media-and-item_revision_media)).
- An answer with files (MEDIA-9) is binary: the length of its header in 4 bytes, the header as JSON with each file's hash, type and size and the hashes that are missing, then the files' bytes one after the other.
- On the device, the files are in Cache Storage, in the cache `notablia-media`, each under `/media/<sha256>` with its type. The local database's `media` table names those that are there, so that screens follow them ([Device data](./device-data.md)). Each download first compares the two: a file the browser lost is loaded again, and one the table doesn't know is kept.

## How the rules are checked

- Unit tests in `packages/feed` check media objects, relative and absolute `src`, `alt` for images and the revision with media (MEDIA-1, MEDIA-2, MEDIA-5).
- Unit tests in `packages/sources` check type recognition, size limits, hash checks, failed files and retries (MEDIA-3, MEDIA-4, MEDIA-6, MEDIA-7) against a test server, and that a user gets only their own files, as many as fit into an answer (MEDIA-9).
- End-to-end tests against the local stack check that a stored file is deleted once nothing uses it (MEDIA-8).
- Unit tests of the app check the download, the items left out while their media are missing and the cleanup (MEDIA-10, MEDIA-11). An end-to-end test plays an item with media offline under the production policy (MEDIA-12). Unit tests also check the order of the downloads and what a mobile connection leaves out (MEDIA-14), the picture on each kind of card and the text in its place while it is missing (MEDIA-10, MEDIA-16), that a device without room keeps what fits and asks for no more (MEDIA-15), and that a hosted feed with an unknown file is refused (MEDIA-13).

## Trade-offs

- **Storage costs grow with media.** Each distinct file is stored once, and MEDIA-4 bounds a feed, but a user who previews many feeds with media leaves files behind for a day (DATA-7).
- **notablia doesn't check that a field names the right sort of file.** A feed written by hand can give a word a picture as its `sound`. It is stored, and its card can't play it. The vocabulary tool can't make this mistake, because it goes by the file's folder and ending.
- **Items with media arrive later than the rest.** On a slow connection, a new source's media-free items are learnable first.
- **Not every browser says that a connection is mobile.** Without that information, everything is downloaded unless the browser asks to save data.

## Not chosen

| Option | Why not |
| --- | --- |
| Loading media from the source's host | The page would have to load from any host, files would break and change behind the user's back, and the host would see when someone learns. |
| Files in the local database | Sounds that fill the disk would cost the database, and the answers in it (see [On the device](#on-the-device)). |
| Files in the browser's private file system (OPFS) | Filling the disk with them cost the database in Chromium too. |
| Media inside the feed, as Base64 | Feeds would hit their 5 MB limit at once, and every version would carry every file again. |
| notablia converting, resizing or cutting files | The backend would process content and run a media toolchain, against the vision's rule that adapters live at the edge. |
| A short-lived address for each file, straight from S3 | A word's sound has about 25 KB, so 6,000 of them would be 6,000 requests, each with its own wait on the connection. Together they are about 40 requests. It would also open the buckets to requests from web pages, and put their names into the page's policy. It becomes useful with files over 4 MB. |
| SVG images | An SVG can contain scripts and load other files. Diagrams are described as text and drawn by the app ([Diagrams](./diagrams.md)). |
| A public CDN in front of the bucket | Files of private sources (M10b) and hosted sources (M7c) must stay private. A CDN with signed addresses can come later if downloads are slow. |
| Refusing a version when a file fails | Files are copied after the version is stored (MEDIA-6), and one broken file would block every other change of the source. |
