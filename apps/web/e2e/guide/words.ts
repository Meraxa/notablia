import { type FeedItem, revision } from "@notablia/feed";
import {
  createScheduler,
  RATINGS,
  rateAndRecord,
  uuidv7,
  wayToPractise,
} from "@notablia/scheduler";
import type { Upload } from "./month";

// The vocabulary list in the guide's images of "Vocabulary", and the reviews
// that make its words due in the ways the images show.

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

/**
 * Reviews of three words, so that they are due since yesterday: "thorough"
 * from English, "board game" and "mistake" from German, to be typed (VOC-6).
 * The source's ID is new in every run, and with it the number of reviews
 * after which a word is typed.
 */
export async function wordReviews(feedId: string): Promise<Upload[]> {
  const scheduler = await createScheduler();
  const uploads: Upload[] = [];
  for (const [id, direction, way] of [
    ["thorough", "understand", "flip"],
    ["board-game", "produce", "type"],
    ["mistake", "produce", "type"],
  ] as const) {
    const skillId = `${feedId}/${id}/${direction}`;
    const item = WORDS.find((entry) => entry.id === id) as FeedItem;
    const itemRevision = await revision(item);
    const ways = direction === "produce" ? (["flip", "type"] as const) : (["flip"] as const);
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
