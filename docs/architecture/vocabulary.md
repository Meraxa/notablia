---
type: Explanation
title: Vocabulary
description: How words are learned in both directions - two skills per word, never both on one day, flip cards, typing, listening and speaking in turn, how an answer is compared and rated, and the tables a vocabulary repository keeps.
status: draft
tags: [architecture, vocabulary, scheduling, exercises]
---

# Vocabulary

A word is an item of the kind `vocab`: a word or phrase in the language the user learns, with its translation ([Feed format](./feed-format.md#word)).
Understanding a word and producing it are different abilities, so each direction is a skill of its own, with its own card ([Scheduling](./scheduling.md#skills-and-cards)).
Each time a direction is due, notablia picks one of the ways to practise it.
[Vocabulary](../guide/content/vocabulary.md) in the user guide describes what users see, and [Build a vocabulary list](../guide/authors/build-a-vocabulary-list.md) where the words come from.

Everything on this page runs on the device, offline, like the rest of learning ([Device data](./device-data.md)), except speaking, which needs a connection (VOC-22).

## Directions

| Skill | Shown | Recalled | Named on the card |
| --- | --- | --- | --- |
| `understand` | The word | Its translation | "English to German" |
| `produce` | The translation | The word | "German to English" |

The names of the languages come from the item's `language` and `translationLanguage`.

| ID | Rule |
| --- | --- |
| VOC-1 | A word has two skills, `understand` and `produce`, each with its own card, events and due time. Nothing a user does in one direction changes the other's card. |
| VOC-2 | Which direction of a word comes first is drawn from its feed's and its item's ID, half of the words each way. It is the same on every device and never changes. |
| VOC-3 | On a learning day (SCH-4), only one direction of a word comes up: the one already rated that day, and the one rated first if two devices rated both; otherwise the one whose card is due, the more overdue one if both are; otherwise the new one. The other waits for a later day. Sessions and Today's counts leave it out until then. A marked word's directions never come up (SCH-26, VOC-32). |
| VOC-4 | A word's second direction becomes a new item on the first learning day after the day its first direction was first rated on which VOC-3 lets it come up. Within a source, new items in feed order (SCH-6) and waiting second directions take turns: the next one is of the sort the source introduced fewer of that day, and a new item when they are equal. Waiting second directions come in the order their first directions were first rated. |
| VOC-5 | A practice step of a lesson that names a word shows its first direction as a flip card. Until the lesson is finished, both directions are gated (CRS-4); afterwards, the second one follows VOC-4. |
| VOC-32 | **Never ask again** marks both directions of a word together, and **Learn again** takes both back together, with events of the same moment (SCH-25, SCH-30). A marked word comes in neither direction and counts as known (STAT-10). Taken back, each direction goes on with its own card, and the second one follows VOC-4 from the day the first was first rated. |

**Why two skills:** recognizing "thorough" in a text says little about finding it while speaking.
With one card for both, the easy direction would push the hard one away, or the hard one would bring the easy one back too often.

**Why never both on one day (VOC-3):** the first direction gives away the answer to the second.
A card that waits is a day late at most each time its other direction is in the way, and the more overdue one always goes first, so neither can hold the other back for good.

**Why both sorts take turns (VOC-4):** without it, a list of thousands of words would show every word in one direction before any second direction.

**Why both directions together (VOC-32):** who knows a word has no need of either direction, and marking each on its own would bring the other back the next day.

## Ways to practise

| ID | Rule |
| --- | --- |
| VOC-6 | A direction that has never been rated, or that was started over (UPD-11), comes as a flip card. After that, each time it comes up, its way is drawn from those that fit the word, each equally likely: `understand` has the flip card and, for words with a sound, listening (VOC-18); `produce` has the flip card, typing for words that can be typed (VOC-7), and speaking for words that can be spoken (VOC-20). If the device can't use the drawn way at that moment, the way is drawn again from the others. The draw uses the skill's ID and the number of its ratings since it was last new, so it is the same on every device and after the app was closed. |
| VOC-7 | A word can be typed when it has at most 3 words and 40 characters, doesn't end in `.`, `!`, `?` or `…`, and contains no `/`. Text in parentheses and the leading words of VOC-10 don't count. Whole sentences are therefore never typed. |

**Why a flip card first:** nobody can type a word they have never seen.
The flip card introduces it, and its translation with it.

**Why at random:** the owner wants the ways mixed.
All ways of one direction rate the same card, because they test the same thing: whether the user can find the word, or its meaning.

**Why the draw is repeatable:** closing a session on a typing card and opening it again must not turn it into an easier flip card.

## The cards

| ID | Rule |
| --- | --- |
| VOC-8 | A word's flip card shows the source's title, the direction and the word or the translation. Turned over, it adds the other side, the example sentence with its translation, the note and **Open in source**, each if the item has it, and the four ratings (SCH-1). |
| VOC-9 | A typing card shows the source's title, the direction, the translation and a text field, "Type it in English". **Check**, or the Enter key, checks the answer and is disabled while the field is empty; **I don't know** gives up. The field switches off the keyboard's suggestions, correction, spell checking and capitals, and names the word's language, so the keyboard doesn't give the answer. |
| VOC-10 | A typed answer is right when it equals the item's `word`, or one of its `accept` entries, after both are prepared: Unicode NFD without combining marks, lowercase, apostrophes removed, every other character that isn't a letter or digit turned into a space, and runs of spaces joined. Text in parentheses can be typed or left out. In English, a leading "to", "a", "an" or "the" is ignored. Everything else counts, so a spelling mistake is a wrong answer. |
| VOC-11 | A right answer is rated **Good**; a wrong one and **I don't know** are rated **Again**. The rating is recorded when the answer is checked, as a review event like any other (SCH-15), and is final (SCH-3). The card then turns over: it says "Right" or, for a wrong answer, "Not quite" with what was typed; after **I don't know** it shows the word without a verdict. Below the card stands when it comes back ("Comes back in 4 days."). **Continue**, or the Enter key, shows the next card. |
| VOC-12 | When the typed answer isn't right but is the word of another item of the same source with the same languages and the same translation, both compared as in VOC-10, nothing is rated. The card says "fault is right too, but another word is asked here. It starts with m." and the user tries again, as often as needed. |

**Why notablia rates a typed answer:** the answer is there to compare, so asking for a rating would add a step to every card.
**Good** is the rating for most cards the user remembers ([Answer exercises and rate yourself](../guide/learning/answer-and-rate.md#rate-yourself)); how easy it was can't be told from the text.

**Why a spelling mistake is wrong, but case and accents aren't:** typing is what trains spelling.
A capital letter or an accent depends on the keyboard more than on what the user knows, and the card shows the right spelling afterwards.

**Why VOC-12:** "Fehler" is "mistake" and "fault".
In the owner's list, more than 100 translations belong to several words, and a user who knows one of them hasn't forgotten anything.

## Sounds

A word's sound is a file its source brings along ([Media](./media.md)).

| ID | Rule |
| --- | --- |
| VOC-17 | A word with a sound on the device has a button **Play** on both sides of its cards, on the result of a typing or speaking card, and below the word in Search or in the source panel when the item is opened (SRC-36), not in a row. Selecting it with the mouse leaves the focus where it is, so the card's keys still work. The sound plays only when the user selects it, except on a listening card. A new sound stops the one that plays, and so does leaving the card or opened item. |
| VOC-18 | A listening card shows the source's title, the direction and **Play**, but not the word, not even as the button's name for screen readers, and plays the word once when it appears. If the browser refuses that, the user selects **Play**. **Show answer** turns it over: the word and all of VOC-8, and the user rates it like a flip card. |
| VOC-19 | **Can't listen now**, below **Show answer**, draws another way for the card. Until an hour has passed, this device draws no listening, also after the app was closed. A word whose sound isn't on the device yet draws another way too (MEDIA-10). |

**Why the user rates a listening card:** the answer is the translation, which has many right wordings, as with typing it.

**Why no sound by itself on other cards (VOC-17):** the owner learns in places where unexpected sound is unwelcome.

## Pictures

A word's picture shows what it means, like its translation does.

| ID | Rule |
| --- | --- |
| VOC-29 | A word with a picture on the device shows it above its translation: before the card is turned over from German to English, and after that from English to German. Search and the source panel show it when the item is opened (SRC-36); a list row shows the translation without a picture (SRC-29). Without the translation, such as on the front of a card from English to German or on a listening card, there is no picture. Screen readers skip it, because the translation next to it says the same. |
| VOC-30 | On a typing card, the picture is smaller (MEDIA-16) so everything fits without scrolling. Enter checks the answer (VOC-9). Once the answer is checked, the picture has its full size. |

**Why with the translation (VOC-29):** next to the English word, the picture would give its meaning away.
Next to the German one, it ties the English word to a thing instead of to another word.
It never says more than the translation: where that leaves something open, such as which kind of "Bank" is meant, the translation has to say it, because not everyone sees the picture.

**Why no setting:** a picture takes nothing away from the card, and a list without pictures looks as before.

## Speaking

The browser turns speech into text (`SpeechRecognition`), and notablia compares the text.

| ID | Rule |
| --- | --- |
| VOC-20 | A word can be spoken when it has at most 8 words and contains no `/`, no `…` and no `...`. Text in parentheses doesn't count. |
| VOC-21 | A speaking card shows the source's title, the direction, the translation, "Say it in English" and **Speak**, **I don't know** and **Can't speak now**. **Speak** starts the recognition in the word's language, `en-US` for plain `en`, with up to 5 alternatives, and says "Listening…" until the browser stops or **Stop** is selected. For half a second after that, the card ignores clicks and keys, because other buttons then stand where **Stop** was. Until notablia has heard the user once on the device, the card says "Your browser turns your voice into text. Chrome sends it to Google for that. notablia only gets the text." |
| VOC-22 | Speaking is drawn only on a device whose browser has speech recognition, with a connection, and unless the user refused the microphone. When the recognition fails for another reason than silence, or doesn't start within 8 seconds although the microphone is allowed, the card says "Speech recognition isn't available right now." and changes to another way. As after **Can't speak now**, this device then draws no speaking for an hour. |
| VOC-23 | An answer is right when one of the alternatives is, compared as in VOC-10. It is rated **Good** and shown as in VOC-11. Another right word is treated as in VOC-12. |
| VOC-24 | When notablia hears something else, the card says "notablia heard: bored game. Try once more." and nothing is rated. The second time, it turns over with what was heard, the word and the four ratings, and the user rates. **I don't know** is rated **Again**. |
| VOC-25 | When nothing is heard, or nothing comes from the browser for 8 seconds, the card says "notablia heard nothing. Try again." It doesn't count as a try. The time in which the browser asks for the microphone doesn't count towards the 8 seconds. |
| VOC-26 | notablia neither records nor stores nor sends what the user says or what was heard. |

**Why the user rates after two tries (VOC-24):** the recognition mishears short words, names and accents.
Rating a mistake of the machine as **Again** would bring back words the user knows well.

**Why numbers and homophones aren't handled:** a browser may write "three" as "3" and "flour" as "flower".
The alternatives catch some of it, and the user's own rating the rest.

**Why whole sentences up to 8 words, unlike typing:** saying a phrase is what it is for, and it takes a second.

## The vocabulary repository

A vocabulary list is kept in a git repository of its own, as tables, and built into a feed.
The tool that builds it, `scripts/vocabulary.mjs`, is part of the public [`notablia-feed` skill](./hosted-sources.md#the-notablia-feed-skill): the agent that sets up a repository copies it there.
It is one file that needs only Node, so the repository has nothing to install.

```text
vocabulary/
  source.json       the source's title, description and languages
  words/
    kitchen.csv     one table per topic
    work.csv
  sounds/
    kitchen/        one file per word, named by its ID
  images/
    kitchen/        the same for pictures
  vocabulary.mjs    builds learn.json
  upload.mjs        uploads it (Uploads)
  notablia.json     the source it is uploaded to
  .github/workflows/upload.yml   runs both with each push
  learn.json        the feed, not committed
```

| Column | Required | Holds |
| --- | --- | --- |
| `id` | the column | The word's ID. Left empty for a new word; the tool fills it in (VOC-15). |
| `word` | yes | The word or phrase |
| `translation` | yes | Its translation |
| `accept` | no | Other answers that count as right, separated by a vertical bar |
| `example`, `exampleTranslation` | no | A sentence with the word, and its translation |
| `note` | no | Anything worth knowing about the word |

| ID | Rule |
| --- | --- |
| VOC-13 | Every `words/*.csv` is a table in UTF-8 whose first row names the columns, separated by commas or by semicolons, as spreadsheets in German write them. A column whose name starts with `x-` is ignored, and so are empty rows; any other unknown column stops the build, and so does a row with more cells than columns, which usually misses its quotation marks. |
| VOC-14 | The feed holds one `vocab` item with the policy `memorize` for each row: the tables by file name, and the rows of each in order. `source.json` gives the feed's `source` fields, and with `language` and `translationLanguage` the languages of every word. |
| VOC-15 | A row without an ID gets one from its table and its word, such as `kitchen/board-game`, with a number if it is taken. The tool writes it into the table, so the word keeps its ID and its progress when it is corrected later. It changes nothing else in a table. |
| VOC-16 | The build stops without writing anything, neither a feed nor an ID, when a row misses its word or its translation, two rows have the same ID or the same word and translation, or something breaks a limit of the format ([Feed format](./feed-format.md#word)): the form of an ID, the length of a text, 10,000 words or 5 MB. It names every table and row that is wrong, counting rows as a spreadsheet does. |
| VOC-27 | A word has a sound when `sounds/` holds a file with its ID as the path and `.mp3`, `.m4a`, `.ogg` or `.webm` as the ending, such as `sounds/kitchen/board-game.mp3`. The tool computes its hash for the feed (MEDIA-1). Two files for one word stop the build, and so does an empty file, one over 4 MB, or more than 300 MB of sounds and pictures together (MEDIA-4, UP-7). A file without a word or with another ending is named and left out. |
| VOC-28 | `node vocabulary.mjs --sounds` makes a file for each word without one: Amazon Polly speaks the word, without text in parentheses, through the AWS CLI, with the voice `voice` of `source.json`, or for English without it the American voice Joanna. It uses the most natural engine Polly offers for the voice in the CLI's region: generative, neural or standard. It says beforehand how many sounds and characters that is, and asks; `--yes` answers beforehand, and where nobody can answer, it makes none without it. If Polly fails, the sounds made so far stay, and the next run makes the rest. Without `--sounds`, the tool never calls anything outside the repository. |
| VOC-31 | A word has a picture when `images/` holds a file with its ID as the path and `.avif`, `.webp`, `.png`, `.jpg` or `.jpeg` as the ending, such as `images/kitchen/board-game.webp`. The rules of VOC-27 hold for it too, except that a picture is at most 2 MB (MEDIA-3). When the pictures are larger than 100 KB on average, the tool says how large they are and names the guide's page on making them smaller; it changes no file. |

**Why tables:** a spreadsheet program edits them, git shows a changed word as one changed line, and an agent adds rows without touching the rest.

**Why the tool ships with the skill:** the vision gives exact work to scripts and judgment to the agent ([Vision](../vision.md#authoring-you-type-agents-wire)).
An agent that wrote thousands of items by hand would drop some and invent IDs.

The repository uploads the built file with its sounds and pictures by itself ([Uploads](./uploads.md)), or the user adds it like any other, without them ([Hosted sources](./hosted-sources.md)).

## How the rules are checked

- Unit tests in `packages/feed` check valid and invalid words and their revisions, and the tool: both separators, quoted cells, filled-in IDs that stay, and each reason to stop (VOC-13 to VOC-16).
- Unit tests in `packages/scheduler` check, with a fixed clock, the first direction, that only one direction of a word comes up on a day, also with both due, and the turns of new items and second directions (VOC-2 to VOC-4), that a marked word comes in neither direction and, taken back, follows VOC-4 (VOC-32), and the draw of the way (VOC-6).
- Unit tests of the app check which words are typed (VOC-7), the comparison, with the cases of VOC-10 as a table, the ratings and the event they record (VOC-11), another right word (VOC-12) and a word in a lesson (VOC-5). Stories show both cards in every state.
- Unit tests of the app check on which side of each card the picture shows (VOC-29, VOC-30), the draw with and without a sound, a connection, speech recognition and the hour of a pause (VOC-6, VOC-19, VOC-22), and a speaking card with a simulated recognition: right, misheard once and twice, silence, another right word and a refused microphone (VOC-21 to VOC-25). Unit tests of the tool check the files of `sounds/` and `images/`, and the words sent to Polly, with a stand-in for the AWS CLI (VOC-27, VOC-28, VOC-31).
- The owner tries speaking once in a browser on a laptop, because the tests simulate speech recognition.
- An end-to-end test learns two words over two days in a production build, the second day offline: each comes in its first direction only, on the next day in the second one, and a word is typed wrong, comes back after the app was closed, and is typed right. Back online, every rating reaches the account (VOC-1 to VOC-4, VOC-6, VOC-9 to VOC-11). Its source has a fixed ID, so the drawn directions and ways are the same in every run.

## Trade-offs

- **A slip of the finger counts as forgotten.** The card comes back within minutes, and FSRS shortens its interval. `accept` holds spellings that are right, not typical mistakes.
- **Speaking depends on the browser's maker.** Chrome sends the recording to Google, other browsers have no recognition, and nobody promises how good it is. The other ways always work.
- **Typing is harder than a flip card,** and both rate the same card, so FSRS sees more scatter than with one way.
- **A picture helps where life doesn't.** Recalling a word from its translation and a picture is a little easier than finding it in a conversation. Listening and the other direction come without it.
- **A long list takes long.** Each direction counts towards **New items per day** (SCH-7): 6,000 words are 12,000 new items, more than three years at 10 a day. Words marked **Never ask again** count for nothing (SCH-27).

## Not chosen

| Option | Why not |
| --- | --- |
| One item per direction | The author would keep two items per word in step, and Search and Statistics would show every word twice. |
| A skill for each way to practise | Five cards per word would test the same knowledge over and over, on five schedules. |
| The user rates typed answers | The owner chose the quicker way. A slip costs one short repeat. |
| Forgiving small typing mistakes | "Form" and "from" are one slip apart, and so are many real mistakes. |
| Typing the translation | A German translation has many right wordings, so most checks would be unfair. |
| Multiple choice | Picking is easier than recalling, and the owner left it out for now. |
| A setting for the user's own language | Each word names its two languages, so there is nothing left for a setting to decide. |
| Comparing the user's pronunciation with a recording | It needs a speech model of our own. The recognition already shows whether others would understand the word. |
| Recognizing speech on the device only (`processLocally`) | Few devices have the language pack yet. It would remove the connection and Google, so it is worth another look later. |
| Typing what one hears | It tests spelling and hearing at once, for a direction that asks for the meaning. |
| Recording the way in the review event | Nothing uses it yet, and the event format and the database would have to change for it. |
| The picture alone as the question | Many pictures fit several words: a handshake can be "to greet", "agreement" or "colleague". |
| A picture found or drawn by notablia for words without one | It needs a paid service and a check that each picture fits. An agent can add pictures to the repository. |
| Asking the first time by typing | A new word would always start with a wrong answer. |
