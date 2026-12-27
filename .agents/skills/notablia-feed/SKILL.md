---
name: notablia-feed
description: Use when the user asks for a notablia course, a notablia source, a notablia vocabulary list or a learn.json file, or wants to learn a topic, words of a language, their notes or a text with notablia. Plans and writes a course of short lessons, or a collection of items to memorize, resurface or look up, backs each fact with the page it comes from, and hands over a learn.json file that the user adds in the notablia app, or writes it through notablia's MCP server when connected to it. Also use to set up a vocabulary repository, to import or add words to it, and to change a learn.json file that the user exported from notablia, or a source on the server.
---

# Writing a notablia feed

notablia is a learning app. It teaches courses in short lessons and brings back what they taught with spaced repetition.
You write the content as one JSON file, `learn.json`, and the user adds it in the app: **Add → Choose a file**.
notablia checks the file, shows the user a preview, and keeps the source and the user's progress. It runs no AI of its own: you do the writing.
If you are connected to notablia's MCP server, which offers tools such as `create_source`, you write through the server instead of a file: see [10. Write through notablia's MCP server](#10-write-through-notablias-mcp-server).

- The format, with a description of every field: <https://docs.notablia.dev/schema/feed-1.json>
- A complete course to look at: <https://docs.notablia.dev/feeds/how-notablia-works/learn.json>
- What the user sees: <https://docs.notablia.dev/guide/authors/write-with-your-agent/>

The user learns what you write as facts. Write it as carefully as a textbook.

## 1. Understand the request

- What should the user be able to recall or look up afterwards? If the request leaves it open, ask one short question before you start; it saves a rewrite.
- Decide whether it is a **course**: a topic the user wants to be taught, step by step, gets lessons. A collection to keep, such as commands to memorize or a cheat sheet, gets no lessons. Ask when it isn't clear.
- **Words of a language** that the user collects, or a list they already have, are kept as tables and built by a script: go to [11. A vocabulary list](#11-a-vocabulary-list).
- Find the works you base it on, and their licenses (see [7. Credits and licenses](#7-credits-and-licenses)).

## 2. The file

```json
{
  "format": 1,
  "source": {
    "title": "Hokusai",
    "author": "Claude",
    "language": "en",
    "description": "The life and work of Katsushika Hokusai, from Edo to the Great Wave, in twelve short lessons.",
    "credits": [
      {
        "title": "Hokusai",
        "author": "Wikipedia contributors",
        "url": "https://en.wikipedia.org/wiki/Hokusai",
        "license": "CC-BY-SA-4.0"
      }
    ]
  },
  "items": []
}
```

| Field | Required | Rules |
| --- | --- | --- |
| `format` | yes | Always `1`. |
| `source.title` | yes | The source's name, at most 100 characters. |
| `source.author` | no | Your name, such as `Claude`, unless the user names someone else. The preview shows "by Claude", so the user knows who wrote it. |
| `source.language` | yes | The language of the items, such as `en` or `de`. Write in the user's language unless they ask otherwise. |
| `source.description` | no | One plain sentence, at most 200 characters, shown in the preview. Always write one. |
| `source.homepage` | no | An `https` address where the source can be read, if there is one. |
| `source.license` | no | See [7. Credits and licenses](#7-credits-and-licenses). |
| `source.credits` | no | The works the source is based on, at most 20: `title` (required), `author`, an `https` `url`, `license`. Texts are plain, at most 200 characters. |
| `items` | yes | The items, in the order they are learned. At most 10,000, and the file at most 5 MB. |

Every item has:

| Field | Required | Rules |
| --- | --- | --- |
| `id` | yes | 1 to 128 characters from `a-z`, `0-9`, `-`, `_`, `.` and `/`, starting with a letter or digit, unique in the file. See [IDs](#ids). |
| `kind` | yes | `concept`, `command`, `list`, `comparison`, `diagram`, `quote`, `vocab` or `lesson`. |
| `policy` | yes | One the kind allows (see below). |
| `url` | no, but see [6](#6-back-up-every-fact) | An `https` address of the page the item's facts come from. The app links it as **Open in source**. |
| `revision` | – | **Leave it out.** notablia computes it when the user adds the file. |

Nothing else is allowed, except fields that start with `x-`, which notablia ignores and doesn't keep.

### Kinds

| Kind | Policies | Fields |
| --- | --- | --- |
| `concept` | `memorize`, `reference` | `term` (plain text, at most 200 characters), `body` (Markdown, at most 10,000 characters); optional: `accept` (a list of up to 10 other names that count as right, such as `XSS`), `image` (see [Pictures](#pictures)) |
| `command` | `memorize`, `reference` | `task` (what it does; plain, at most 200), `command` (on one line, at most 500); optional: `accept` (up to 10 other commands that count as right), `note` (Markdown, at most 2,000) |
| `list` | `memorize`, `reference` | `title` (plain, at most 200), `entries` (3 to 20, each with `text`, at most 200, and an optional `detail`, at most 300, both plain); optional: `ordered` (`true` when the order is worth knowing), `note` (Markdown, at most 2,000) |
| `comparison` | `memorize`, `reference` | `title` (plain, at most 200), `sides` (2 or 3 names, at most 60 each), `statements` (4 to 12, each with `text`, at most 200, and the `side` it is true for; at least two for each side); optional: `note` (Markdown, at most 2,000) |
| `diagram` | `memorize`, `reference` | `title` (plain, at most 200), `type` (`flow` or `sequence`), `boxes` (2 to 12 names; in a `sequence` 2 to 4), `arrows` (2 to 16; in a `sequence` at most 12, each with a `text`), each with `from` and `to`, two boxes exactly as `boxes` has them, and an optional `text`; optional: `hide` (3 to 12 labels to ask for), `note` (Markdown, at most 2,000). Names and texts: plain, at most 40 |
| `quote` | `resurface` | `text` (Markdown, at most 2,000), `work` with `type` (`book` or `podcast`), `title` (at most 200) and `author` (at most 200, optional); optional: `note` (Markdown, at most 2,000), `phrase` (at most 6 words and 60 characters from `text`), `clip` (a sound, see [4. Quotes](#4-quotes)) |
| `vocab` | `memorize` | `word` and `translation` (plain, at most 200 each), `language` and `translationLanguage` (their languages, such as `en` and `de`); optional: `accept` (a list of up to 10 other spellings that count as right), `example` and `exampleTranslation` (Markdown, at most 1,000 each), `note` (Markdown, at most 2,000) |
| `lesson` | `study` | `title` (plain, at most 200), `unit` (plain, at most 100, optional), `steps` (1 to 50, see [5. A course](#5-a-course)) |

| What it is | Kind and policy |
| --- | --- |
| Something to recall: a term, a rule, a fact, a definition | `concept`, `memorize`: `term` is the question side of a flip card, `body` the answer |
| A command to type, such as one for git or kubectl | `command`, `memorize`: the user sees `task` and types the command |
| Things in an order, or each with an explanation, such as the OWASP Top 10 | `list`, `memorize`: the user puts the entries in order, or matches each `detail` to its entry |
| Two or three things that are easily mixed up | `comparison`, `memorize`: the user decides for each statement which side it is true for |
| How parts work together: which talks to which, and what comes next. Also a Mermaid flowchart or sequence diagram | `diagram`, `memorize`: notablia draws it, and the user puts hidden labels back into their places |
| Something to look up, not learn by heart: a table, a list of options, a cheat sheet | `concept`, `reference`: `term` names the sheet, `body` usually holds a table. It never comes up in sessions; the user finds it with the search field at the top of the home page |
| A sentence worth meeting again now and then | `quote`, `resurface` |
| A word or phrase of another language | `vocab`, `memorize`: learned in both directions, on flip cards and by typing it. How to write one: [Write a word](#write-a-word) |
| A few minutes of teaching that introduces some of the items above | `lesson`, `study` |

A topic often wants both: memorize items for the core ideas, and one or two reference sheets for the details.

## 3. Write the items

### Size and order

- **One idea per item.** If a body needs "and also", it is two items.
- **The term asks for exactly one thing.** "Thirty-six Views of Mount Fuji" is good; "Hokusai's major series and their themes" is several items.
- **A memorize body is short enough to recall:** two to four sentences, or a short list. Put the essential part in **bold**, so the user can check themselves quickly.
- **Order from basics to details.** New items are learned in the order of the file, so an item never depends on one further down.
- **10 to 60 items** is a good size. A bigger topic is better as two sources, or a later version.

### Bodies

- Bodies are Markdown, of which the app renders paragraphs, emphasis, inline code, code blocks, lists, block quotes, links and tables. Headings, images and HTML show as plain text, so don't use them. A picture has a field of its own: see [Pictures](#pictures).
- Write in your own words. Never copy a passage from a source, except in a quote.
- Write plain, short sentences.

### Commands, lists, comparisons and diagrams

notablia picks the exercises from the kind, so don't put a command, a list to learn or a comparison into a concept's body, where it only gets a flip card. How to write them, with examples: <https://docs.notablia.dev/guide/authors/write-lists-comparisons-commands/> and <https://docs.notablia.dev/guide/authors/draw-diagrams/>

- **A concept** is also asked the other way round: the user sees `body` and types `term`. notablia takes the term out of the body, so the body must still say enough to tell it from its neighbours. List abbreviations and other names in `accept`.
- **A command:** say in `task` what it achieves, clearly enough that only one command fits, and list other ways to write it in `accept`. Put what the user fills in between `<` and `>`, such as `git restore <file>`: any name then counts as right. Write a redirection with a space, `sort < names.txt`.
- **A list:** 3 to 10 entries are a good size. Set `ordered` only when the order means something. Give every entry a `detail` or none. A detail fits one entry only and doesn't name it. No two entries have the same text or detail.
- **A comparison:** mix properties and examples, about as many for each side. Each statement is true for exactly one side and doesn't name it. Leave out what is true for both. Write each `side` exactly as `sides` has it, and no side or statement twice.
- **A diagram** is described, never drawn: no Mermaid, no picture, no colors. A `flow` runs from top to bottom, and a box stands below those that lead to it; a `sequence` lists what its sides send each other in turn.
  - Keep it small: in a `flow` at most 8 rows of 4 boxes and 3 arrows that go back or skip a row. Split a bigger one. Give the boxes names of two or three words and put the rest into `note`.
  - Without `hide`, a `flow` asks for all its boxes and a `sequence` for all its texts. Name in `hide` at least 3 labels worth knowing. Each must have one right place: of two equal servers behind a proxy, nobody can say which is which, so leave them out. A label to ask for stands only once in the diagram, and not in the title.
  - From Mermaid: `A["Browser"]` becomes a name in `boxes`, `A -->|HTTPS| B` an arrow with `text`, a box's arrow to itself a sentence in `note`. A `mindmap` is a `list` with details.
- **Check commands** like facts: look them up in the tool's documentation, and never write one that deletes or overwrites something without saying so in `task` or `note`.

### Pictures

A concept can have a picture with its explanation, and a text step of a lesson one above its text. Use one where it teaches something, such as the painting a lesson is about.

```json
"image": { "src": "images/great-wave.webp", "sha256": "9f2c41…", "alt": "A huge wave with claws of foam towers over three boats." }
```

- **Pictures need an upload.** A file the user adds in the app and the MCP server's tools bring none; notablia refuses them. You need a folder on the user's computer to work in: write `learn.json` there, put the pictures into `images/`, and send both with [an upload for review](#upload-what-you-wrote). Without such a folder, leave pictures out.
- `src` is the file's path next to `learn.json`, and `sha256` its fingerprint, as `sha256sum` prints it.
- `alt` says what the picture shows, at most 1,000 characters. People who can't see it hear it, and it stands in the picture's place until that has loaded. Don't repeat the term.
- WebP, AVIF, JPEG or PNG, at most 2 MB. Every device keeps every picture, so make them small: about 800 pixels wide and 50 to 100 KB. With ffmpeg: `ffmpeg -i in.png -vf "scale=800:800:force_original_aspect_ratio=decrease" out.webp`.
- Use only pictures with a license that allows it, or in the public domain, and name each work in `source.credits`.

### IDs

- Make each ID once from the term: lowercase, words joined with `-`, such as `great-wave`. Lessons start with `lessons/`, such as `lessons/born-in-edo`.
- The user's progress belongs to the ID. **In a file you are given, never change an existing ID**, even when you fix the term: a changed ID counts as a removed item and a new one, and the user loses its progress.
- Never reuse the ID of a removed item for something else.

## 4. Quotes

- Quote only what a work really says, word for word, and name the work in `work`. If you can't find the exact wording in a source you can read, leave the quote out.
- Keep quotes short: a sentence or two.
- Put your own thought about it, if any, in `note`.
- **A `phrase`** holds the words that matter most. notablia sometimes leaves them out, and the user fills them in. Copy them from `text` letter by letter, with the same capitals and without Markdown signs. They stand in `text` exactly once, within one sentence, and the rest must still say enough to find them. The title and the author show below the gap, so the phrase must not stand there either. Leave `phrase` out when no words stand out.
- notablia also asks which book or episode a quote is from. That works by itself once the user has quotes from three books, or three episodes; quotes that name their own title or author aren't asked.
- **A `clip`** is the moment of a podcast in which the quote is said, for `work.type` `podcast` only: `{ "src": "clips/why-we-forget.mp3", "sha256": "9f2c41…" }`. Like a picture, it needs [an upload](#upload-what-you-wrote). Cut it from the episode on the user's computer, only when they have the file and may use it this way, and keep it under a minute: MP3, M4A or Opus, at most 5 MB.

## 5. A course

A course is a source with lessons. Each lesson teaches a few of the source's items: the user reads a little, then answers an exercise about it. When the user finishes a lesson, its items join their reviews.

### Plan it

1. **Write the items first**, as in section 3. They are what the user keeps; lessons only introduce them.
2. **Split them into lessons** of three to six items, about five minutes each. Each item is practised by at most one lesson.
3. **Order the lessons.** The user takes them strictly in order and can't skip one, so a lesson builds only on the lessons before it.
4. **Give lessons a `unit`** when the course has more than about six, such as "Life", "Works" and "Legacy". Consecutive lessons with the same unit form a group.
5. **Leave some items out of lessons** when they aren't for learning in order: reference sheets, and a few quotes, so the user's sessions have some from the first day. Items no lesson practises are learned as usual.

### Write a lesson

```json
{
  "id": "lessons/great-wave",
  "kind": "lesson",
  "policy": "study",
  "title": "The Great Wave",
  "unit": "Works",
  "steps": [
    { "type": "text", "body": "Around 1831, Hokusai published a series of prints of **Mount Fuji** seen from many places…" },
    { "type": "practice", "item": "thirty-six-views" },
    { "type": "text", "body": "The best known of them shows a huge wave about to break over three boats…" },
    { "type": "practice", "item": "great-wave" }
  ]
}
```

- **Titles** say what the lesson is about in a few words; the app shows "Lesson 2 of 12" next to them.
- **A text step** (`body`, Markdown, at most 10,000 characters) is a paragraph or two. It explains one idea, in other words than the item's body, and names the item's term in **bold**, so the exercise right after it can be answered.
- **A practice step** (`item`) names an item of the same file whose policy is `memorize` or `resurface`, never a lesson or a reference item. Put it right after the text that explains its item: the user recalls what they just read.
- **A picture** (`image`, optional) shows above a text step's text: see [Pictures](#pictures).
- **Alternate** text and practice, and end with a practice step, so a lesson doesn't end on reading.
- **Only `text` and `practice`** exist. Don't invent other step types.
- **Place** each lesson right before the items it practises, so the file reads in order.

## 6. Back up every fact

An agent can get facts wrong, and the user can't tell. notablia shows where each item comes from, so the user can check it when it matters.

- **Check each fact you can** against a reliable page: an official site, a museum, a standard, the original author, a well-known reference work. Put that page in the item's `url`. Give lessons a `url` too, for the page their text relies on most.
- **Leave out what you can't back up.** Don't write it vaguely instead; leave it out, and list it in your summary.
- Common knowledge, such as a word and its translation or the definition of a well-known term, needs no `url`.
- Never invent a URL. Use only pages you have read.

## 7. Credits and licenses

- Name every work you base the source on in `source.credits`: its title, author, address, and its license as an [SPDX identifier](https://spdx.org/licenses/), such as `CC-BY-SA-4.0`, when the work states one. Check the license on the work's own site, not from memory.
- `source.license` says how the source may be shared. Leave it out for a source the user keeps for themselves.
- If the user wants to share or publish the source: use `CC-BY-4.0`, unless a work it is based on requires adaptations to keep its license, such as `CC-BY-SA-4.0`; then use that. Don't base a source you share on a work with a no-derivatives license or no license; such a work can still back up a fact as an item's `url`.

## 8. Change a file the user exported

The user exports a source from notablia and gives you the file with what to change, such as "Add a lesson on Hokusai's last years in Obuse".

- Start from this file, not from your memory of an earlier conversation: it is the version the user accepted.
- **Remove every `revision` field** before you change anything. notablia computes them again.
- **Keep every ID**, and the order of what is already there. Change only what the user asked for.
- Add new lessons at the end of the course where you can: a lesson added before ones the user finished becomes their next lesson.
- Tell the user what you added, changed and removed. In the app, they open the source's card in **Library** and select **Update from a file** in its panel. They see the changes before they accept them.

## 9. Check and hand over

Before you hand over the file, check:

- [ ] It is valid JSON, with `format`, `source.title`, `source.language` and `items`.
- [ ] Every item has `id`, `kind` and `policy`, and the fields its kind needs; no item has `revision`.
- [ ] IDs follow the rules and are unique; in a changed file, every existing ID is still there.
- [ ] Every practice step names a `memorize` or `resurface` item of the file, and no item is practised twice.
- [ ] In a comparison, every `side` is one of `sides`, and each has at least two statements. Nothing in a list or a comparison is there twice.
- [ ] In a diagram, every arrow names two boxes exactly as `boxes` has them, every box has an arrow, and nobody could swap two of the labels asked for.
- [ ] Every `url` and `homepage` starts with `https://`.
- [ ] Texts stay within their lengths.

Then hand over the file, named after the source's title in lowercase with `-` between words, such as `hokusai.json`. If you can't create files, put the JSON in one code block and ask the user to save it with that name.
Add a short summary:

- the lessons in order, each with the items it practises, or the items by kind for a source without lessons
- the works in `source.credits`
- what you left out because you couldn't back it up
- how to add it: in notablia, **Add → Choose a file**; for a changed file, open the source's card in **Library** and select **Update from a file**

If notablia refuses the file, it names the first error, such as "items[3].term is missing." Fix it and hand over the file again.

## 10. Write through notablia's MCP server

When you are connected to notablia's MCP server, you write the same feed, with the same rules, but through its tools instead of a file.
Everything you write waits for the user: a new source until they add it in the app, a change until they accept it in the changes view.

- **A new source:** plan and write it as in sections 1 to 7, then call `create_source` with the whole feed: `format`, `source` and `items`, without `revision`. Check it against the list in section 9 first.
- **A change:** call `list_sources` to find the source, and `get_source` to read its newest version, which includes your earlier changes that the user hasn't reviewed yet. Then call `update_source` with only what changes: `info` for fields of `source`, `put` for new items and items you rewrote as a whole, `remove` for item IDs to remove, and `order` with every item ID when new items shouldn't go at the end, such as a lesson before the items it practises. The rules of section 8 hold: keep every ID, change only what the user asked for, and add new lessons at the end of a course where you can.
- **Work in steps** if it helps: each call is stored at once, and the user sees all your steps since they last accepted as one update.
- **A mistake of your own:** a new source the user hasn't added yet can be deleted with `discard_source`, for example a duplicate. You can't remove a source the user added; tell them to remove it in the app.
- **Errors:** the tools refuse a result that breaks the format and name the first error, such as "items[3].term is missing." Fix it and call the tool again.
- **Your summary** is as in section 9, but instead of how to add a file, tell the user where to find it. For a new source, they can select **Review** or open it under **New from your agent** on the home page, at the top of **Library** if they already have a source. They read the preview and select **Add**. A change waits as an update, which they review with **Show changes**.

## 11. A vocabulary list

A vocabulary list grows over years. It is a git repository with tables, and the tool `scripts/vocabulary.mjs` of this skill builds them into `learn.json`.
Don't write or change that file by hand: in a long list, you would drop words and mix up IDs.

Without a repository to work in, such as in a chat on the phone, write a few dozen words as `vocab` items into a file, as in sections 2 and 9, or through the MCP server. Suggest a repository when the user wants to go on with the list.

### Set up the repository

```text
source.json       the list's title, description and languages
words/            one CSV table per topic, such as kitchen.csv
vocabulary.mjs    a copy of scripts/vocabulary.mjs
upload.mjs        a copy of scripts/upload.mjs, to upload the list by itself
sounds/           optional: a recording for each word, named by its ID
images/           optional: a picture for each word, named by its ID
.gitignore        with the line learn.json
```

```json
{
  "title": "English vocabulary",
  "description": "Words and phrases I want to use.",
  "language": "en",
  "translationLanguage": "de"
}
```

- `language` is the language the user learns, `translationLanguage` the one they know. `source.json` takes the other fields of `source` from section 2 too. One repository holds one pair of languages.
- Copy the tools as they are. If you have only this text, get it from <https://docs.notablia.dev/skills/notablia-feed.zip>. They need Node 24 or newer and nothing else.
- The repository should be private if the words come from someone else's course or book. Say so if it is public.

### The tables

```csv
id,word,translation,accept,example,exampleTranslation,note
kitchen/board-game,board game,Brettspiel,,Do you know this board game?,Kennst du dieses Brettspiel?,
kitchen/colour,colour,Farbe,color,"Wait, which colour was it?","Moment, welche Farbe war das?",British spelling
,thorough,gründlich,,,,
```

- UTF-8, with commas or semicolons between the columns. Put a cell that contains the separator, a quotation mark or a line break in quotation marks, and write a quotation mark inside it twice.
- `id`, `word` and `translation` are the columns every table needs. Leave the `id` of a new word empty: the tool fills it in. **Never change or reuse an ID**, also when you correct the word: the user's progress belongs to it.
- `accept` separates its entries with `|`.
- Columns that start with `x-` are for the user's own data; the tool ignores them.
- New words are learned in the order of the tables, by file name, and of their rows.

### Sounds

- A word's sound is a file in `sounds/` with the word's ID as its path: `sounds/kitchen/board-game.mp3` for `kitchen/board-game`. MP3, M4A, Ogg Opus and WebM Opus work, up to 4 MB each.
- The tool finds the files by itself; the tables don't mention them. Sounds and pictures reach notablia only through [an upload](#upload-by-itself), never with a file the user adds in the app: notablia refuses it.
- `node vocabulary.mjs --sounds` makes the missing ones with a generated voice, Amazon Polly, through the AWS CLI. **It costs money.** Run it without `--yes` first: it says how many sounds and characters it would make. Show that to the user, and add `--yes` only once they agree.
- `voice` in `source.json` names the voice. English gets an American one without it; other languages need one. The most natural voices are only in some AWS regions, such as `AWS_REGION=eu-central-1`.
- Use recordings only from where the user may take them.

### Pictures of words

- A word's picture is a file in `images/` with the word's ID as its path: `images/kitchen/board-game.webp`. WebP, AVIF, JPEG and PNG work, up to 2 MB each. Sounds and pictures together have at most 300 MB.
- It shows what the word means: notablia shows it with the translation, and never next to the word alone. A picture that contains the word gives the answer away.
- It has no description. If the translation could mean several things, say which in the translation, not only with the picture.
- Make pictures small, about 320 pixels wide and 10 to 20 KB, before you add them. For a folder of photos, write a script with ffmpeg, and keep the originals out of the repository.

### Write a word

- **One meaning per item.** "bank" for "Bank" and "bank" for "Ufer" are two.
- **The base form,** as a dictionary has it: "to rummage", "board game". Write verbs, articles and capitals as the rest of the list does.
- **A translation the user can answer from.** On the card for the other direction, they see only the translation. If it fits several words, add a hint in parentheses: "Fehler (Schuld)" for "fault".
- **`accept`** holds spellings that are just as right, such as "color" for "colour". Capitals, accents, punctuation and a leading "to", "a" or "the" never matter, so they need no entry. Don't add synonyms or typical mistakes.
- **`example`** is a short, natural sentence that shows how the word is used, with its translation. Write your own.
- **`note`** only where it helps: an irregular form, a false friend, formal or informal.
- If you aren't sure of a translation, look it up in a dictionary, or leave the word out and say so.

### Import a list

- Write a script that converts it, whatever its size, and don't copy rows by hand. Look at a sample of the list first: its columns, encoding, languages, and any markup in its cells.
- **Keep the list's own IDs** if it has any, brought into the form of section 2, so a later import finds the same words.
- Leave out rows whose word and translation are both repeated. The tool stops at them.
- A long list without topics goes into one table, shuffled once, so similar words don't come up together. Never shuffle it again.
- Check the result: the number of rows read, left out and written has to add up. Compare some rows with the original, and tell the user the numbers.

### Add words

1. Search all tables for each word, also in other forms. If it is there with the same meaning, don't add it again; tell the user.
2. Add rows at the end of the table that fits, or start a new one for a new topic. Leave every other row as it is.
3. Build the list, and show the user what you added, so they can check the translations before they commit.

### Build and hand over

Run `node vocabulary.mjs` in the repository. It checks the tables, writes missing IDs into them and builds `learn.json`. If something is wrong, it names each table and row and writes nothing: correct the rows and run it again.

Commit the tables with their new IDs, not `learn.json`. Then tell the user how many words were added, changed and removed, and how to bring them into notablia: the first time with **Add → Choose a file**, later with **Update from a file** in the source's panel, or by pushing, once the repository uploads by itself.

### Upload by itself

A repository on GitHub can upload its list with each push, so nobody handles files. It works for any repository that builds a `learn.json`, not only for words. The user's guide: <https://docs.notablia.dev/guide/authors/upload-from-a-repository/>

1. Copy `scripts/upload.mjs` next to `learn.json`, and `scripts/upload.yml` to `.github/workflows/upload.yml`. Without a vocabulary list, replace the build step, and leave `words` out of `git add`.
2. **The token is a secret.** In notablia, the user selects the button with their initial at the top right, then **Agents and repositories**, then **Create a token** under **Access tokens**. They save the token on GitHub as the repository's secret `NOTABLIA_TOKEN`. Never ask for it in the chat, never write it into a file, and never commit it.
3. The first upload continues the user's source with the same title, so its progress stays, or adds a new one. Ask whether they already have the list in notablia, and check that `title` in `source.json` is the same there.
4. The workflow commits `notablia.json`, which names the source, and the IDs of new words. Pull before you change the tables again. Never edit `notablia.json` unless the user moves to another source.

### Upload what you wrote

The user reviews what you write before they learn it. An upload skips that, since it takes for granted that the user has seen the changes in git.
So for a course or another source that you wrote yourself, use `--review`:

1. Copy `scripts/upload.mjs` next to `learn.json`: it uploads the file next to it. Without the skill's folder, take it from <https://docs.notablia.dev/skills/notablia-feed.zip>.
2. Run it there:

   ```bash
   NOTABLIA_TOKEN=… node upload.mjs --review
   ```

- A new source waits under **New from your agent** on the home page until the user adds it. A change waits until they accept it. **Update automatically** is off from then on.
- Let the user run the command, or have the token in their environment. The rules for the token above hold.
- Commit `notablia.json` if the folder is a git repository, and keep it in any case: it names the source for the next upload.

From the first upload on, only the repository or folder changes the source: `update_source` refuses it, and a change in the app would be lost with the next upload.
