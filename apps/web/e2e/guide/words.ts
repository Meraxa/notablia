import { createHash } from "node:crypto";
import { gzipSync } from "node:zlib";
import { type FeedItem, revision } from "@notablia/feed";
import {
  createScheduler,
  RATINGS,
  rateAndRecord,
  uuidv7,
  wayToPractise,
} from "@notablia/scheduler";
import { expect, type Page } from "@playwright/test";
import type { Upload } from "./month";

// The vocabulary list in the guide's images of "Vocabulary" and "Listen to
// words and say them", and the reviews that make its words due in the ways the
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

/** Uploads the list with its sounds as upload.mjs does (UP-1 to UP-3), and returns the source's ID. */
export async function uploadWithSounds(token: string): Promise<string> {
  const send = async (method: string, path: string, body?: Uint8Array) => {
    const response = await fetch(`http://localhost:3002/upload${path}`, {
      method,
      headers: { authorization: `Bearer ${token}` },
      ...(body ? { body: body as BodyInit } : {}),
    });
    expect(response.ok, `${method} ${path}: ${response.status}`).toBe(true);
    return response;
  };
  for (const { id, sound } of WITH_SOUNDS.items) {
    await send("PUT", `/files/${sound.sha256}`, recording(id));
  }
  await send("POST", "", gzipSync(JSON.stringify(WITH_SOUNDS)));
  const { sources } = (await (await send("GET", "")).json()) as { sources: { id: string }[] };
  return sources[0]?.id ?? "";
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

/**
 * Reviews of words, so that they are due since yesterday, each in its way
 * (VOC-6). The source's ID is new in every run, and with it the number of
 * reviews after which a word comes in that way.
 */
export async function wordReviews(feedId: string, words: readonly Due[]): Promise<Upload[]> {
  const scheduler = await createScheduler();
  const uploads: Upload[] = [];
  const { items } = words === HEARD_AND_SAID ? WITH_SOUNDS : VOCABULARY;
  for (const [id, direction, way] of words) {
    const skillId = `${feedId}/${id}/${direction}`;
    const item = items.find((entry) => entry.id === id) as FeedItem;
    const itemRevision = await revision(item);
    const understand = "sound" in item ? (["flip", "listen"] as const) : (["flip"] as const);
    const ways = direction === "produce" ? (["flip", "type", "speak"] as const) : understand;
    let count = 2;
    while (wayToPractise<string>(skillId, count, ways) !== way) count++;

    // Each review comes when the card is due. The first one is now, and then
    // all are moved back so that the last due time was yesterday.
    const times: number[] = [];
    let card: ReturnType<typeof rateAndRecord>["card"] | undefined;
    let at = new Date();
    for (let review = 0; review < count; review++) {
      times.push(at.getTime());
      card = rateAndRecord(scheduler, {
        skillId,
        revision: itemRevision,
        card,
        rating: RATINGS.good,
        shownAt: at,
        ratedAt: at,
        utcOffset: 0,
      }).card;
      at = card.dueAt;
    }
    const moved = Date.now() - DAY - at.getTime();
    for (const time of times) {
      const answered = new Date(time + moved);
      uploads.push({
        id: uuidv7(answered),
        kind: "review",
        skill_id: skillId,
        revision: itemRevision,
        rating: RATINGS.good,
        feedback: null,
        shown_at: new Date(answered.getTime() - 8000).toISOString(),
        answered_at: answered.toISOString(),
        utc_offset: 0 - answered.getTimezoneOffset(),
      });
    }
  }
  return uploads;
}
