import { type Card, createScheduler, RATINGS, rateAndRecord } from "@notablia/scheduler";
import type { ItemRow } from "./db";

export const BROWSE_FIXTURE = { feedId: "browse", title: "A book of things", versionId: "v1" };

export function wordRow(position: number): ItemRow {
  return {
    feedId: BROWSE_FIXTURE.feedId,
    itemId: `word-${position}`,
    position,
    kind: "vocab",
    policy: "memorize",
    revision: `word-${position}`,
    url: null,
    content: {
      word: position === 0 ? "thorough" : `word ${position}`,
      translation: position === 0 ? "gründlich" : `Wort ${position}`,
      language: "en",
      translationLanguage: "de",
      example: "He gave the draft a **thorough** read.",
      exampleTranslation: "Er hat den Entwurf **gründlich** gelesen.",
      note: "A German translation, easy to look up.",
    },
  };
}

/** A skill's card after one Easy, as sync puts it on the device. */
export async function rated(cardId: string, at = new Date()): Promise<Card> {
  return rateAndRecord(await createScheduler(), {
    skillId: cardId,
    card: undefined,
    revision: "test",
    rating: RATINGS.easy,
    ratedAt: at,
    shownAt: at,
    utcOffset: 0,
  }).card;
}

const boxes = [
  "Browser",
  "Proxy",
  "Source service",
  "Data API",
  "Queue",
  "Worker",
  "Storage",
  "Library",
];

function item(
  itemId: string,
  position: number,
  kind: string,
  policy: string,
  content: ItemRow["content"],
): ItemRow {
  return {
    feedId: BROWSE_FIXTURE.feedId,
    itemId,
    position,
    kind,
    policy,
    content,
    revision: itemId,
    url: null,
  };
}

export const ALL_BROWSE_KINDS = [
  wordRow(0),
  item("quote", 1, "quote", "resurface", {
    text: "There is a way to make this work.\n\nGive it a little time.",
    work: { type: "book", title: "A book of things", author: "Ada Example" },
  }),
  item("concept", 2, "concept", "memorize", {
    term: "Spaced repetition",
    body: "A review at the right time.",
  }),
  item("command", 3, "command", "memorize", { task: "Find files", command: "git ls-files" }),
  item("list", 4, "list", "reference", {
    title: "Things to bring",
    entries: [{ text: "Notebook" }, { text: "Pencil" }],
  }),
  item("comparison", 5, "comparison", "reference", {
    title: "Morning and evening",
    sides: ["Morning", "Evening"],
    statements: [
      { side: "Morning", text: "Start reading" },
      { side: "Evening", text: "Read again" },
    ],
  }),
  item("diagram", 6, "diagram", "reference", {
    title: "A wide exchange",
    type: "sequence",
    boxes,
    arrows: boxes.slice(1).map((to, i) => ({ from: boxes[i], to, text: "Send a request" })),
  }),
  item("lesson", 7, "lesson", "study", {
    title: "Read this first",
    steps: [{ type: "text", body: "Welcome." }],
  }),
  item("unknown", 8, "timeline", "reference", { title: "Dates" }),
];
