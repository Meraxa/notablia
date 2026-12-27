import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { type FeedItem, revision } from "@notablia/feed";
import {
  createScheduler,
  RATINGS,
  type Rating,
  rateAndRecord,
  uuidv7,
  wayToPractise,
} from "@notablia/scheduler";
import { expect, type Page } from "@playwright/test";
import type { Upload } from "./month";

// The vocabulary list in the guide's images of "Vocabulary", "Listen to words
// and say them" and "Pictures", a course with pictures, and the reviews that make its words due in the ways the
// images show.

const DAY = 24 * 60 * 60_000;

const word = (
  id: string,
  word: string,
  translation: string,
  more: Record<string, string> = {},
) => ({
  id,
  kind: "vocab" as const,
  policy: "memorize" as const,
  word,
  translation,
  language: "en",
  translationLanguage: "de",
  ...more,
});

const WORDS = [
  word("thorough", "thorough", "gründlich", {
    example: "He gave the draft a **thorough** read.",
    exampleTranslation: "Er hat den Entwurf **gründlich** gelesen.",
    note: "Say it like *THUH-ruh*. Not to be confused with “through”.",
  }),
  word("board-game", "board game", "Brettspiel", {
    example: "Do you know this **board game**?",
    exampleTranslation: "Kennst du dieses **Brettspiel**?",
  }),
  word("mistake", "mistake", "Fehler", {
    example: "Everybody makes a **mistake** now and then.",
    exampleTranslation: "Jeder macht mal einen **Fehler**.",
  }),
  word("fault", "fault", "Fehler"),
  word("advice", "advice", "Rat"),
  word("sluggish", "sluggish", "träge"),
];

/** The list as vocabulary.mjs builds it. */
export const VOCABULARY = {
  format: 1,
  source: { title: "English vocabulary", language: "en" },
  items: WORDS,
};

/** Stands in for a word's recording; nobody hears it in an image. */
const recording = (id: string) => new Uint8Array(Buffer.from(`ID3 ${id}`));

/** The same list with a sound for each word, as a repository uploads it. */
const WITH_SOUNDS = {
  ...VOCABULARY,
  source: {
    ...VOCABULARY.source,
    description: "English words and phrases with their German translations.",
  },
  items: WORDS.map((item) => ({
    ...item,
    sound: {
      src: `sounds/${item.id}.mp3`,
      sha256: createHash("sha256").update(recording(item.id)).digest("hex"),
    },
  })),
};

/** Uploads the list with its sounds, and returns the source's ID. */
export function uploadWithSounds(token: string): Promise<string> {
  const files = WORDS.map(({ id }) => recording(id));
  return upload(token, WITH_SOUNDS, files);
}

const sha256 = (file: Uint8Array) => createHash("sha256").update(file).digest("hex");
/** The pictures drawn for the stories. */
const drawn = (name: string) =>
  new Uint8Array(
    readFileSync(new URL(`../../src/components/picture.sample-${name}.webp`, import.meta.url)),
  );
const [GAME, PRINT] = [drawn("word"), drawn("print")];

/** "board game" with a picture. */
const WITH_PICTURE = {
  ...VOCABULARY,
  items: WORDS.filter(({ id }) => id === "board-game").map((item) => ({
    ...item,
    image: { src: "images/board-game.webp", sha256: sha256(GAME) },
  })),
};

const PRINT_IMAGE = {
  src: "images/great-wave.webp",
  sha256: sha256(PRINT),
  alt: "A huge wave with claws of foam towers over a boat, with Mount Fuji small in the distance.",
};

/** A course whose first lesson shows a picture. */
const COURSE = {
  format: 1,
  source: { title: "Hokusai's prints", author: "Claude", language: "en" },
  items: [
    {
      id: "lessons/great-wave",
      kind: "lesson",
      policy: "study",
      title: "The Great Wave",
      steps: [
        {
          type: "text",
          body: "Around 1831, Hokusai was past seventy when he began a series on Japan's highest mountain.\n\nIn its best-known print, **Mount Fuji** is the smallest thing in the picture. The eye goes to the wave first, and finds the mountain in its hollow.",
          image: PRINT_IMAGE,
        },
        { type: "practice", item: "great-wave" },
      ],
    },
    {
      id: "great-wave",
      kind: "concept",
      policy: "memorize",
      term: "The Great Wave off Kanagawa",
      body: "Hokusai's best-known print, from the series *Thirty-Six Views of Mount Fuji*.",
      image: PRINT_IMAGE,
    },
  ],
};

/** Uploads both, and returns the ID of the list. */
export async function uploadWithPictures(token: string): Promise<string> {
  await upload(token, COURSE, [PRINT]);
  return upload(token, WITH_PICTURE, [GAME]);
}

/** Uploads a feed with its files as upload.mjs does (UP-1 to UP-3), and returns the source's ID. */
async function upload(token: string, feed: object, files: Uint8Array[]): Promise<string> {
  const send = async (method: string, path: string, body?: Uint8Array) => {
    const response = await fetch(`http://localhost:3002/upload${path}`, {
      method,
      headers: { authorization: `Bearer ${token}` },
      ...(body ? { body: body as BodyInit } : {}),
    });
    expect(response.ok, `${method} ${path}: ${response.status}`).toBe(true);
    return response;
  };
  for (const file of files) await send("PUT", `/files/${sha256(file)}`, file);
  const stored = await send("POST", "", gzipSync(JSON.stringify(feed)));
  return ((await stored.json()) as { source: string }).source;
}

/**
 * Replaces the browser's speech recognition, which test browsers don't have:
 * it listens until `say` tells it what it heard.
 */
export function replaceSpeechRecognition(page: Page) {
  return page.addInitScript(() => {
    class Recognition extends EventTarget {
      start() {
        Object.assign(window, { listening: this });
        setTimeout(() => this.dispatchEvent(new Event("start")));
      }
      stop() {
        this.dispatchEvent(new Event("end"));
      }
      abort() {
        this.dispatchEvent(new Event("end"));
      }
    }
    Object.assign(window, { SpeechRecognition: Recognition, webkitSpeechRecognition: Recognition });
  });
}

/** Lets the replaced recognition hear `text`. */
export function say(page: Page, text: string) {
  return page.evaluate((transcript) => {
    const { listening } = window as unknown as { listening: EventTarget };
    listening.dispatchEvent(
      Object.assign(new Event("result"), { results: [[{ transcript, confidence: 1 }]] }),
    );
    listening.dispatchEvent(new Event("end"));
  }, text);
}

type Due = readonly [
  id: string,
  direction: "understand" | "produce",
  way: "flip" | "listen" | "type" | "speak",
];

/** "thorough" from English, "board game" and "mistake" from German, to be typed. */
export const READ_AND_TYPED: readonly Due[] = [
  ["thorough", "understand", "flip"],
  ["board-game", "produce", "type"],
  ["mistake", "produce", "type"],
];

/** "thorough" to be heard, and "board game" to be said. */
export const HEARD_AND_SAID: readonly Due[] = [
  ["thorough", "understand", "listen"],
  ["board-game", "produce", "speak"],
];

/** "board game" from German, with its picture. */
export const SHOWN: readonly Due[] = [["board-game", "produce", "flip"]];

/** The words as the source of these reviews has them. */
function itemsOf(words: readonly Due[]): readonly { id: string }[] {
  if (words === HEARD_AND_SAID) return WITH_SOUNDS.items;
  return words === SHOWN ? WITH_PICTURE.items : VOCABULARY.items;
}

/**
 * As many reviews of a card as `count`, the last two rated Good, so long ago that
 * the card is due since yesterday. The others are rated `earlier`: with Again,
 * the card next comes back in days, however many reviews there are.
 */
export async function dueReviews(
  skillId: string,
  itemRevision: string,
  count: number,
  earlier: Rating = RATINGS.good,
): Promise<Upload[]> {
  const scheduler = await createScheduler();
  // Each review comes when the card is due. The first one is now, and then
  // all are moved back so that the last due time was yesterday.
  const reviews: { time: number; rating: Rating }[] = [];
  let card: ReturnType<typeof rateAndRecord>["card"] | undefined;
  let at = new Date();
  for (let review = 0; review < count; review++) {
    const rating = review >= count - 2 ? RATINGS.good : earlier;
    reviews.push({ time: at.getTime(), rating });
    card = rateAndRecord(scheduler, {
      skillId,
      revision: itemRevision,
      card,
      rating,
      shownAt: at,
      ratedAt: at,
      utcOffset: 0,
    }).card;
    at = card.dueAt;
  }
  const moved = Date.now() - DAY - at.getTime();
  return reviews.map(({ time, rating }) => {
    const answered = new Date(time + moved);
    return {
      id: uuidv7(answered),
      kind: "review",
      skill_id: skillId,
      revision: itemRevision,
      rating,
      feedback: null,
      shown_at: new Date(answered.getTime() - 8000).toISOString(),
      answered_at: answered.toISOString(),
      utc_offset: 0 - answered.getTimezoneOffset(),
    };
  });
}

/**
 * Reviews of words, so that they are due since yesterday, each in its way
 * (VOC-6). The source's ID is new in every run, and with it the number of
 * reviews after which a word comes in that way.
 */
export async function wordReviews(feedId: string, words: readonly Due[]): Promise<Upload[]> {
  const uploads: Upload[] = [];
  const items = itemsOf(words);
  for (const [id, direction, way] of words) {
    const skillId = `${feedId}/${id}/${direction}`;
    const item = items.find((entry) => entry.id === id) as FeedItem;
    const understand = "sound" in item ? (["flip", "listen"] as const) : (["flip"] as const);
    const ways = direction === "produce" ? (["flip", "type", "speak"] as const) : understand;
    let count = 2;
    while (wayToPractise<string>(skillId, count, ways) !== way) count++;
    uploads.push(...(await dueReviews(skillId, await revision(item), count)));
  }
  return uploads;
}
