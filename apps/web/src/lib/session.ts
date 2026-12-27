import {
  type Card,
  type Direction,
  type Feedback,
  type Interval,
  interval,
  isDirection,
  nextCard,
  type Pick,
  planDay,
  quotesForToday,
  RATINGS,
  type Rating,
  rateAndRecord,
  recordFeedback,
  recordQuote,
  recordRating,
  type Scheduler,
  type Session,
  startSession,
  timesDrawn,
  wayToPractise,
} from "@notablia/scheduler";
import {
  type NoteShown,
  noteOf,
  type QuoteContent,
  quoteContent,
  schedules,
  skillsOf,
  type VocabContent,
  vocabContent,
} from "@/kinds";
import { isCommand } from "@/kinds/command/answers";
import type { ComparisonShown } from "@/kinds/comparison";
import { canName, isNamed } from "@/kinds/concept/answers";
import type { DiagramShown } from "@/kinds/diagram";
import type { ListShown } from "@/kinds/list";
import { type Asked, askFor } from "@/kinds/parts";
import { type QuoteQuestion, questionFor } from "@/kinds/quote/questions";
import { type AnswerCheck, canSay, canType, checkAnswers } from "@/kinds/vocab/answers";
import { gatedOn } from "./courses";
import { type DeviceDb, deviceDb, type ItemRow, utcOffset } from "./db";
import { recordReview } from "./device-data";
import { hasFile } from "./media-files";
import { readSettings } from "./settings";
import { canRecognizeSpeech } from "./speech";
import { activeSources, newItemsOf, readDayEvents } from "./start";

// A session on the device (SCH-9 to SCH-18, RES-6, DEV-7).
// docs/architecture/scheduling.md, "Sessions" and "Resurfacing".

interface ItemBase {
  skillId: string;
  revision: string;
  /** The source's title. */
  source: string;
  url: string | null;
}

/** What a card shows: an item from notes or one direction of a word to recall, or a quote to read again. */
export type SessionItem =
  | (ItemBase & { kind: "note"; headline: string; content: NoteShown })
  | (ItemBase & { kind: "vocab"; feedId: string; direction: Direction; word: VocabContent })
  | (ItemBase & { kind: "quote" } & QuoteContent);

/**
 * A running session: the scheduler's order, and the items and cards it uses.
 * Items, settings and today's quotes are read when it starts, so a download or
 * a change of settings meanwhile doesn't change it (DEV-7, SET-3).
 */
export interface Learning {
  scheduler: Scheduler;
  session: Session;
  timeZone: string;
  items: ReadonlyMap<string, SessionItem>;
  /** The current state of every card the session may show, by skill ID. */
  cards: ReadonlyMap<string, Card>;
  /** How often each quote got feedback with its current text, by `feedbackKey`, which decides what it asks (QUO-1). */
  feedback: ReadonlyMap<string, number>;
}

/**
 * How a word is practised (VOC-6): turned over and rated by the user, with the
 * word shown or only heard, or typed, or said.
 */
export type Way = "flip" | "listen" | "type" | "speak";

/**
 * How an item from notes is practised (EX-2): turned over and rated by the
 * user; its answer typed, a command or a concept's term; a list put in order;
 * a detail or statement matched to its entry or side; or a diagram's hidden
 * labels put back into their places (DIA-7).
 */
export type Exercise = "flip" | "type" | "order" | "match" | "fill";

/** The part of a list, a comparison or a diagram that is asked for (EX-9): only a list is put in order. */
export type AskedOf =
  | { exercise: "order"; content: ListShown; part: Asked }
  | { exercise: "match"; content: ListShown | ComparisonShown; part: Asked }
  | { exercise: "fill"; content: DiagramShown; part: Asked };

/** How long **Can't listen now** and **Can't speak now** last (VOC-19, VOC-22). */
export const PAUSED_WAY_MS = 60 * 60_000;

/**
 * The card to show; one to recall with when it would come back with each
 * rating (SCH-2), and how it is practised this time (EX-2, VOC-6).
 */
export type Shown =
  | {
      pick: Pick;
      item: SessionItem & { kind: "note" };
      intervals: Record<Rating, Interval>;
      exercise: Exercise;
      /** What is asked of a list, a comparison or a diagram; null in the other exercises. */
      asked: AskedOf | null;
    }
  | {
      pick: Pick;
      item: SessionItem & { kind: "vocab" };
      intervals: Record<Rating, Interval>;
      way: Way;
    }
  | {
      pick: Pick;
      item: SessionItem & { kind: "quote" };
      intervals: null;
      /** What it asks before it shows everything; null when it comes to read. */
      question: QuoteQuestion | null;
    };

/** One skill of the item as a session shows it, or null when this app doesn't learn it (KIND-5). */
export function sessionItem(row: ItemRow, skillId: string, source: string): SessionItem | null {
  const base = { skillId, revision: row.revision, source, url: row.url };
  const note = noteOf(row);
  if (note) return { ...base, kind: "note", ...note };
  const word = vocabContent(row);
  if (word) {
    const direction = skillId.slice(skillId.lastIndexOf("/") + 1);
    return isDirection(direction)
      ? { ...base, kind: "vocab", feedId: row.feedId, direction, word }
      : null;
  }
  const quote = quoteContent(row);
  return quote ? { ...base, kind: "quote", ...quote } : null;
}

/**
 * A session of **Cards per session** cards from every due card, today's
 * remaining new items and today's quotes (SCH-9, RES-1 to RES-8). The
 * account's ID seeds the daily draw of quotes (RES-5).
 */
export async function openSession(
  scheduler: Scheduler,
  now: Date,
  timeZone: string,
  account: string,
  db: DeviceDb = deviceDb(),
): Promise<Learning> {
  const [all, rows, stored, feedback, resets, studies, settings] = await Promise.all([
    db.sources.orderBy("addedAt").toArray(),
    db.items.toArray(),
    db.cards.toArray(),
    db.resurfaceEvents.toArray(),
    db.resetEvents.toArray(),
    db.studyEvents.toArray(),
    readSettings(db),
  ]);
  // Items that wait for a lesson are neither new items nor drawn (CRS-4).
  const gated = gatedOn(all, rows, studies);
  // A paused source's items stay out of the session (SRC-21).
  const sources = activeSources(all, now);
  const titles = new Map(sources.map((source) => [source.feedId, source.title]));
  const items = new Map<string, SessionItem>();
  for (const row of rows) {
    const source = titles.get(row.feedId);
    // Items this app doesn't learn stay on the device, out of sessions (KIND-5),
    // and so do reference items, which keep their cards (KIND-8).
    if (source === undefined || !schedules(row)) continue;
    for (const skill of skillsOf(row)) {
      const item = sessionItem(row, skill, source);
      if (item) items.set(skill, item);
    }
  }
  const fresh = newItemsOf(sources, rows, stored, gated);
  // A card whose item left the device, with a new version of its source, isn't
  // shown, nor one whose item became a reference item (KIND-8).
  const { cards, newItems } = planDay({
    cards: stored.filter((card) => {
      const item = items.get(card.cardId);
      return item !== undefined && item.kind !== "quote";
    }),
    newItems: fresh,
    events: await readDayEvents(fresh, now, timeZone, db),
    resets,
    now,
    timeZone,
    newPerDay: settings["new-per-day"],
  });
  const quotes = quotesForToday({
    quotes: [...items.values()].flatMap((item) =>
      item.kind === "quote" && !gated.has(item.skillId) ? [item.skillId] : [],
    ),
    events: feedback,
    account,
    now,
    timeZone,
    perDay: settings["quotes-per-day"],
  });
  return {
    scheduler,
    timeZone,
    session: startSession({
      cards,
      newItems,
      quotes: quotes.left,
      size: settings["session-size"],
      now,
      timeZone,
    }),
    items,
    cards: new Map(cards.map((card) => [card.cardId, card])),
    feedback: timesEach(feedback.map(feedbackKey)),
  };
}

/** A quote as the user saw it: a changed one comes to read first again (QUO-1). */
const feedbackKey = ({ skillId, revision }: { skillId: string; revision: string }) =>
  `${skillId}\n${revision}`;

/** How often each of the values is there. */
function timesEach(values: readonly string[]): ReadonlyMap<string, number> {
  const times = new Map<string, number>();
  for (const value of values) times.set(value, (times.get(value) ?? 0) + 1);
  return times;
}

/** The card to show now, or null when the session is done (SCH-9 to SCH-11). */
export function showNext(learning: Learning, now: Date): Shown | null {
  const pick = nextCard(learning.session, now);
  const item = pick && learning.items.get(pick.skillId);
  if (!pick || !item) return null;
  if (item.kind === "quote") {
    const works = [...learning.items.values()].flatMap((other) =>
      other.kind === "quote" ? [other.work] : [],
    );
    const question = questionFor(
      item,
      item.skillId,
      learning.feedback.get(feedbackKey(item)) ?? 0,
      works,
    );
    return { pick, item, intervals: null, question };
  }
  const card = learning.cards.get(pick.skillId) ?? learning.scheduler.newCard(pick.skillId, now);
  const intervals = {} as Record<Rating, Interval>;
  for (const { rating, intervalMs } of learning.scheduler.preview(card, now)) {
    intervals[rating] = interval(intervalMs);
  }
  if (item.kind === "note") {
    return { pick, item, intervals, ...drawExercise(learning, item) };
  }
  return { pick, item, intervals, way: drawWay(learning, item) };
}

/** The exercises that fit an item besides its flip card (EX-4); a command's is the only one later (EX-2). */
function exercisesFor({ headline, content }: SessionItem & { kind: "note" }): Exercise[] {
  switch (content.kind) {
    case "command":
      return ["type"];
    case "concept":
      return canName(headline, content.body, content.accept) ? ["type"] : [];
    case "list": {
      const { ordered, entries } = content;
      const detailed = entries.every(({ detail }) => detail !== null);
      return [...(ordered ? ["order" as const] : []), ...(detailed ? ["match" as const] : [])];
    }
    case "comparison":
      return ["match"];
    case "diagram":
      return ["fill"];
  }
}

/** The first time a flip card; then a command is typed, and others draw from what fits them (EX-2). */
function drawExercise(
  learning: Learning,
  item: SessionItem & { kind: "note" },
): { exercise: Exercise; asked: AskedOf | null } {
  const { skillId, content } = item;
  const ratings = learning.cards.get(skillId)?.reps ?? 0;
  if (content.kind === "command") {
    return { exercise: ratings === 0 ? "flip" : "type", asked: null };
  }
  const exercises: [Exercise, ...Exercise[]] = ["flip", ...exercisesFor(item)];
  const exercise = wayToPractise(skillId, ratings, exercises);
  const partOf = (asked: AskedOf["content"], by: AskedOf["exercise"]) =>
    askFor(asked, by, timesDrawn(skillId, ratings, exercises, by), `${skillId}\n${ratings}`);
  if (exercise === "order" && content.kind === "list") {
    return { exercise, asked: { exercise, content, part: partOf(content, exercise) } };
  }
  if (exercise === "match" && (content.kind === "list" || content.kind === "comparison")) {
    return { exercise, asked: { exercise, content, part: partOf(content, exercise) } };
  }
  if (exercise === "fill" && content.kind === "diagram") {
    return { exercise, asked: { exercise, content, part: partOf(content, exercise) } };
  }
  return { exercise, asked: null };
}

/** How notablia rates putting in order, matching and filling in: by the entries that went wrong (EX-12). */
export function ratingFor(mistakes: number): Rating {
  if (mistakes === 0) return RATINGS.good;
  return mistakes === 1 ? RATINGS.hard : RATINGS.again;
}

/** Whether what was typed is the command or the term asked for (EX-6, EX-7). */
export function isRight(item: SessionItem & { kind: "note" }, typed: string): boolean {
  const { content, headline } = item;
  if (content.kind === "command") return isCommand(typed, [content.command, ...content.accept]);
  return content.kind === "concept" && isNamed(typed, [headline, ...content.accept]);
}

/** Draws from the ways that fit the word (VOC-6), and again from the others if it is `unusable`. */
function drawWay(
  learning: Learning,
  item: SessionItem & { kind: "vocab" },
  unusable?: ReadonlySet<Way>,
): Way {
  const ways: [Way, ...Way[]] = ["flip"];
  if (item.direction === "understand" && item.word.sound) ways.push("listen");
  if (item.direction === "produce" && canType(item.word)) ways.push("type");
  if (item.direction === "produce" && canSay(item.word)) ways.push("speak");
  const ratings = learning.cards.get(item.skillId)?.reps ?? 0;
  return wayToPractise(item.skillId, ratings, ways, unusable);
}

/** The same card in another way than the one it has. */
function inAnotherWay(learning: Learning, shown: Shown): Shown {
  if (!("way" in shown)) return shown;
  return { ...shown, way: drawWay(learning, shown.item, new Set([shown.way])) };
}

/** Whether the user can't listen or speak at `now` (VOC-19, VOC-22). */
async function isPaused(way: "listen" | "speak", now: Date, db: DeviceDb): Promise<boolean> {
  const paused = await db.pausedWays.get(way);
  if (!paused) return false;
  const since = now.getTime() - paused.since.getTime();
  // A pause from the future comes from a clock set back, and doesn't count.
  return since >= 0 && since < PAUSED_WAY_MS;
}

/** Whether the word's sound is on the device (MEDIA-10). */
async function isHere(sound: string | null, db: DeviceDb): Promise<boolean> {
  if (sound === null || (await db.media.where("sha256").equals(sound).count()) === 0) return false;
  // The browser may have lost it: a card that only plays would be silent.
  return hasFile(sound);
}

/**
 * The card in a way this device can use at `now`: another one than listening
 * while the word's sound isn't here yet, another one than speaking while the
 * browser can't recognize speech, and another one than either while the user
 * can't use it (VOC-19, VOC-22).
 */
export async function inUsableWay(
  learning: Learning,
  shown: Shown,
  now: Date,
  db: DeviceDb = deviceDb(),
): Promise<Shown> {
  if (!("way" in shown)) return shown;
  const { way, item } = shown;
  if (way !== "listen" && way !== "speak") return shown;
  const [able, paused] = await Promise.all([
    way === "listen" ? isHere(item.word.sound, db) : canRecognizeSpeech(),
    isPaused(way, now, db),
  ]);
  return able && !paused ? shown : inAnotherWay(learning, shown);
}

/**
 * **Can't listen now**, **Can't speak now** or a failed recognition: draws
 * another way for the card, and none of that sort for an hour (VOC-19, VOC-22).
 */
export async function pauseWay(
  learning: Learning,
  shown: Shown,
  now: Date,
  db: DeviceDb = deviceDb(),
): Promise<Shown> {
  if ("way" in shown && (shown.way === "listen" || shown.way === "speak")) {
    await db.pausedWays.put({ way: shown.way, since: now });
  }
  return inAnotherWay(learning, shown);
}

/**
 * Compares the answers for a word, what was typed or each alternative that was
 * heard, with it and with its source's other words (VOC-10, VOC-12, VOC-23).
 */
export function checkAnswer(
  learning: Learning,
  item: SessionItem & { kind: "vocab" },
  answers: readonly string[],
): AnswerCheck {
  const words = [...learning.items.values()].flatMap((other) =>
    other.kind === "vocab" && other.feedId === item.feedId && other.direction === item.direction
      ? [other.word]
      : [],
  );
  return checkAnswers(answers, item.word, words);
}

/**
 * Rates the shown card: keeps its review event, with the device's offset from
 * UTC (DEV-13), and its new state on the device (SCH-15, DEV-2), and returns
 * the session after it.
 */
export async function rateShown(
  learning: Learning,
  shown: Shown,
  rating: Rating,
  times: { shownAt: Date; ratedAt: Date },
  db: DeviceDb = deviceDb(),
): Promise<Learning> {
  const { card, event } = rateAndRecord(learning.scheduler, {
    skillId: shown.pick.skillId,
    revision: shown.item.revision,
    card: learning.cards.get(shown.pick.skillId),
    rating,
    ...times,
    utcOffset: utcOffset(times.ratedAt),
  });
  await recordReview(event, card, db);
  const cards = new Map(learning.cards);
  cards.set(card.cardId, card);
  return { ...learning, session: recordRating(learning.session, shown.pick, card), cards };
}

/**
 * Keeps the feedback on the shown quote as a resurface event (RES-6, DEV-13),
 * which makes it done for today (RES-7), and returns the session after it.
 */
export async function giveFeedback(
  learning: Learning,
  shown: Shown,
  feedback: Feedback,
  times: { shownAt: Date; givenAt: Date },
  db: DeviceDb = deviceDb(),
): Promise<Learning> {
  const event = recordFeedback({
    skillId: shown.pick.skillId,
    revision: shown.item.revision,
    feedback,
    ...times,
    utcOffset: utcOffset(times.givenAt),
  });
  // Events are only ever added (DEV-3): an ID already stored fails. Not
  // saved to the account until the backend confirms it (SYNC-1).
  await db.resurfaceEvents.add({ ...event, unsaved: 1 });
  return { ...learning, session: recordQuote(learning.session, shown.pick) };
}
