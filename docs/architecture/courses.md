---
type: Explanation
title: Courses and lessons
description: How a source with lessons becomes a course - the order of its lessons, how a lesson hands its items to spaced repetition, the lesson screen, finished and updated lessons, and where courses show in the app.
status: draft
tags: [architecture, courses, lessons, scheduling]
---

# Courses and lessons

A course teaches a topic in short lessons, one after another, and each lesson hands what it taught to spaced repetition ([Vision](../vision.md#courses-and-lessons)).
A **course** is any source with at least one item of the kind `lesson`; nothing else marks it.
A **lesson** is worked through once, step by step: text, with exercises of the course's items along the way ([Feed format](./feed-format.md#lesson)).

Sessions and lessons do different jobs.
**Sessions are simple and predictable:** each item comes back as its kind's card, on FSRS's schedule, and is rated. What varies is how an item is practised: a word is typed or heard, a list put in order (VOC-6, EX-2).
**Lessons are immersive and flexible:** they teach, and they may challenge the user in whatever form suits the topic.
M7b starts lessons with two kinds of step, text and an exercise of an item, shown as that item's card.
New kinds of step, such as multiple choice with an explanation for each answer, filling a gap, matching or ordering, and short scenarios, are added to lessons later, one at a time, without changing sessions (KIND-6).
[Work through a course](../guide/learning/courses.md) describes what learners see, and [Write a course](../guide/authors/write-a-course.md) what authors and agents write.

Lessons run on the device, offline, like sessions ([Device data](./device-data.md)).

## Order

| ID | Rule |
| --- | --- |
| CRS-1 | A course's lessons come in the order of the feed's items, numbered from 1 ("Lesson 3 of 12"). A lesson's `unit` groups it with the lessons right before it that name the same unit. Lessons without a unit form no group. |
| CRS-2 | A lesson is **finished** when the user has a study event (CRS-9) for it, from any revision, after its last reset event, if it has one (CRS-20). The **next lesson** is the first lesson in order that isn't finished. Only finished lessons and the next lesson can be opened; the lessons after the next one are **locked**. |
| CRS-3 | A course is **finished** when all its lessons are. Starting over (CRS-20) makes it unfinished again. So does a new lesson that arrives with an update (UPD-16), which becomes the next lesson if it comes before the others that aren't finished. |

**Why strictly in order:** an author writes a course so that each lesson builds on the ones before it.
Locked lessons make that order safe to rely on, and the next lesson is never in doubt.

## Lessons and spaced repetition

| ID | Rule |
| --- | --- |
| CRS-4 | An item that a lesson practises (FEED-16) is **gated** until that lesson is finished: it is not a new item for sessions (SCH-6), it doesn't count in Today's "new" (SCH-8), and a gated quote isn't drawn (RES-1). Once the lesson is finished, the item is learned like any other. Items that no lesson practises are never gated. |
| CRS-5 | The answers in a lesson are recorded when the lesson is finished, not before: in one transaction, the app writes a review event (SCH-15) or a resurface event (RES-6) for each exercise answered, with the times it was shown and answered, and the lesson's study event (CRS-9). The cards of the practised items are then rebuilt from their events (SCH-16). |
| CRS-6 | Items first rated in a lesson count towards the day's new items (SCH-7), so the next sessions bring fewer other new items. A lesson is never refused because the day's new items are used up. |

**Why gating:** the lesson introduces the item, with the text that explains it, and the answer in the lesson is its first rating.
Without gating, a session could show a course's item before the lesson that explains it.

**Why one budget:** **New items per day** is how much new material a user takes on per day, wherever it comes from.
Lessons still never wait, because the user chose to start one.

## The lesson screen

| ID | Rule |
| --- | --- |
| CRS-7 | A lesson fills the screen, without the bar, like a session. Its header shows **Leave lesson**, "Lesson 3 of 12" and a progress bar of the steps done. It shows one step at a time: a text step, with its picture beside the text if it has one (HOME-21), and **Continue**, or a practice step: the practised item's card, as a session shows it, but without **Never ask again** (SCH-25), with its ratings or its feedback. The next step follows the rating or **Continue**. A step of a type the running app doesn't know yet is left out (FEED-17). |
| CRS-8 | An exercise rated **Again** comes back once more after the lesson's last step, in the order the exercises were missed, and the progress bar grows by one step for each; the header then adds "Once more". Its second answer is recorded too (CRS-5). It doesn't come back a third time. |
| CRS-9 | After the last step, the lesson is finished: its **study event** is recorded with its own ID (UUIDv7), the skill `<feed ID>/<item ID>/study` (KIND-7), the lesson's revision, when it was finished, and the device's offset from UTC (DEV-13). The screen says "Lesson finished" and "5 items join your reviews." with **Next lesson**, while the next lesson is open, and **Done**. After the course's last lesson it says "You finished How notablia works." instead, with **Done**. **Done** returns to the home page or, when the lesson was opened there, to the course's panel. |
| CRS-10 | **Leave lesson** asks "Leave this lesson?" with "Your answers in this lesson aren't kept. Next time, it starts from the beginning." and **Leave** and **Stay**. Leaving, closing the app or a reload drops the lesson's answers: nothing is recorded, and the lesson isn't finished. |
| CRS-11 | A finished lesson can be read again from **Lessons**, the course's panel or search. It shows the same steps, with "Reading again" in the header, but each exercise shows its answer at once, without ratings or feedback, and **Leave lesson** leaves without asking. It records nothing (SEARCH-14): at its end the screen says "End of the lesson" and "Reading a lesson again doesn't change your reviews." with **Done**. Reading an updated lesson (CRS-12) to its end records a study event with its new revision, and nothing else. |

**Why answers are recorded at the end:** a lesson is one unit of learning, and an item belongs to spaced repetition only once the lesson that introduces it is through.
A lesson takes a few minutes, so leaving one loses little.

**Why read again without ratings:** reviews follow FSRS's schedule, and an extra review on the day of reading would only move them.

## Finished and updated lessons

| ID | Rule |
| --- | --- |
| CRS-12 | A finished lesson whose newest study event names an older revision than the one the user accepted is **updated**: **Lessons** and the course's panel show "Updated" on the lesson until the user reads it again to its end (CRS-11). An updated lesson stays finished, and its items stay ungated (CRS-4). |
| CRS-13 | An item added to a finished lesson by an update is a new item at once, like an item of no lesson (CRS-4), in feed order (SCH-6). |
| CRS-20 | Starting over with a course's source (SRC-47) makes its finished lessons unfinished: it records a reset event (UPD-11) for the skill of each, `<feed ID>/<item ID>/study`, with its accepted revision. A study event counts only when it comes after the lesson's last reset event, in the order of SYNC-6. The first unfinished lesson is next again, the unfinished ones after it are locked (CRS-2), and the items they practise wait for them again (CRS-4). A lesson finished after the start over, also on a device that didn't know of it yet, is finished, wherever it stands in the course. |

**Why updated lessons stay finished:** an author's fix shouldn't lock the lessons after it or take items out of the user's reviews.
The mark invites the user to read what changed.

**Why a reset event for a lesson (CRS-20):** a lesson has a skill ID like an item (KIND-7), and the backend, the device and the progress file take a reset of any skill, so nothing new is stored or migrated.
An app from before the rule keeps the event and shows the lesson as finished; once it is updated, the lesson is unfinished there too, without another download.

## Where courses show

| ID | Rule |
| --- | --- |
| CRS-14 | When the user has a course with an open lesson, the next lesson's card stands beside **Your cards** in **Today** (HOME-7). It shows "Next lesson · 3 of 12", the lesson's title, the course's title and **Continue**, or **Start** for a course's first lesson. It shows the picture of the first step of that lesson that has one. It shows the course studied or started over last, by the newest study event or reset event of its lessons, or, before any, the course added most recently. Paused sources (SRC-21) and finished courses are left out. |
| CRS-15 | While the day's new items are used up (SCH-7), the next lesson's card adds "Today's new items are used up. Another lesson adds more to your reviews." |
| CRS-16 | When no card, new item or quote is left for today, the button of the next lesson's card is the main one of the page (HOME-9). |
| CRS-17 | A course's panel starts with a **Lessons** card: "3 of 12 lessons finished" or "Course finished", **Continue** for the next lesson (**Start** before the first one is finished), and every lesson in order under its unit's title, with its number, its title and its state: "Finished", "Updated", "Next" or "Later". Finished and next lessons open the lesson; later ones can't be selected. |
| CRS-18 | A course's card in **Library** says "3 of 12 lessons", or "Course finished", on a line under its title so a long title keeps its words whole. |
| CRS-19 | While a course's source is paused, its lessons can't be started: the **Continue** button and the next lesson's row are disabled, and the Lessons card says "Paused. Resume this source to continue its lessons." Finished lessons can still be read. |

**Why one course in Today:** **Today** stays one glance, with one thing to continue. **Library** shows every course with its progress.

## How the rules are checked

- Unit tests in `packages/feed` check the lesson kind: valid and invalid lessons, practice steps that name a missing item, a lesson, a reference item or an item another lesson practises (FEED-16, FEED-17), and the lesson's revision.
- Unit tests in `packages/scheduler` check the order, the next and locked lessons, and finished and updated lessons from events (CRS-1 to CRS-3, CRS-12), gating and the day's new items (CRS-4, CRS-6, CRS-13), and the course Today shows (CRS-14).
- Unit tests of the app check what a finished lesson records, in one transaction, and that leaving records nothing (CRS-5, CRS-9, CRS-10), the missed exercises at the end (CRS-8), reading again (CRS-11), and the next lesson's card and texts in **Today** (CRS-14 to CRS-16). Stories show the lesson's steps, the leave dialog, the finished screen, the next lesson's card and the **Lessons** card in each state.
- Unit tests in `packages/scheduler` check that a reset makes a finished and an updated lesson unfinished and gates its items again, that a study event after it finishes the lesson, in every order the events arrive in, and that Today shows the course started over last (CRS-2, CRS-4, CRS-14, CRS-20).
- An end-to-end test adds a course, finishes its first lesson with one exercise missed, checks that its items reach the account and the next session, leaves the second lesson halfway, and reads the first again.

## Trade-offs

- **Leaving loses the lesson.** A lesson left on its last step starts again from the beginning. Lessons are short, so this costs a few minutes at most.
- **A lesson can overshoot the day's budget.** Finishing several lessons in a day introduces more than **New items per day**, and the reviews grow with them. Today says so (CRS-15), but doesn't stop the user.
- **Locked lessons can't be skipped.** A learner who already knows a lesson's topic still works through it.

## Not chosen

| Option | Why not |
| --- | --- |
| A separate setting for lessons per day | A second budget next to **New items per day** that users would have to balance; the owner chose one budget. |
| One scrolling page per lesson | Step by step keeps one thing in view at a time and makes each exercise a clear moment. |
| Recording each answer at once and resuming a left lesson | It would put items into spaced repetition before their lesson is through, and a left lesson would be half finished. |
| A new kind of event for a lesson that starts over | A reset says the same, and devices and the backend know it already (CRS-20). |
| Starting over with a single lesson | Reading it again shows everything in it (CRS-11), and its items can start over one by one (SRC-40). |
| Lessons as cards inside sessions | A lesson takes minutes and would crowd out reviews; separate, like Babbel, the user chooses when to learn something new. |
| Richer exercises in the first version | The step format leaves room for them (FEED-17), and the owner wants lessons to grow into a more immersive, flexible format. M7b starts with the item's own card to try courses out first. |
| Lesson-style exercises in sessions, such as scenarios | Sessions stay simple and predictable: an exercise follows from its item's kind ([Exercises](./exercises.md)), so reviews are quick. Flexibility belongs to lessons. |
| A step of its own for a picture | A picture teaches together with the text that explains it, and a text step can hold a single sentence. |
