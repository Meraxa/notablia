import {
  createScheduler,
  firstDirection,
  otherDirection,
  RATINGS,
  type Rating,
  rateAndRecord,
} from "@notablia/scheduler";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { firstSkillOf, skillsOf } from "@/kinds";
import { acceptUpdate, describeChanges } from "./changes";
import { gatingLessons } from "./courses";
import { deviceDb, type ItemRow, SOURCE_DEFAULTS, skillId } from "./db";
import { clearAccountData, recordReview } from "./device-data";
import { readProgress, statusOf } from "./search";
import { readStart } from "./start";
import { readStatistics } from "./statistics";
import { pendingUpdate } from "./updates";

// An item with several skills: a word has two (VOC-1). The app has no cards
// for words yet, so it doesn't schedule them; these tests say it does, to
// check everything that reads an item's skills.
vi.mock("@/kinds", async (original) => {
  const kinds = await original<typeof import("@/kinds")>();
  return {
    ...kinds,
    schedules: (item: ItemRow) => item.kind === "vocab" || kinds.schedules(item),
  };
});

const TZ = "Europe/Berlin";
const now = new Date("2026-12-28T10:00:00Z");
const tomorrow = new Date("2026-12-29T10:00:00Z");
const scheduler = await createScheduler();
const FEED = "words";

const word = (itemId: string, position: number, change: Partial<ItemRow> = {}): ItemRow => ({
  feedId: FEED,
  itemId,
  position,
  revision: `sha256:${itemId}`,
  kind: "vocab",
  policy: "memorize",
  content: { word: itemId, translation: "Wort", language: "en", translationLanguage: "de" },
  url: null,
  ...change,
});

const first = (itemId: string) => skillId(FEED, itemId, firstDirection(FEED, itemId));
const second = (itemId: string) => otherDirection(first(itemId)) as string;

async function addWords(items: ItemRow[]) {
  await deviceDb().sources.put({
    feedId: FEED,
    url: "https://example.com/words.json",
    versionId: "v1",
    title: "Words",
    author: null,
    homepage: null,
    description: null,
    license: null,
    credits: null,
    itemCount: items.length,
    origin: null,
    addedAt: new Date("2026-12-01T00:00:00Z"),
    ...SOURCE_DEFAULTS,
  });
  await deviceDb().items.bulkPut(items);
}

async function rate(skill: string, at: Date, rating: Rating = RATINGS.easy) {
  const { event, card } = rateAndRecord(scheduler, {
    skillId: skill,
    revision: "sha256:r",
    card: await deviceDb().cards.get(skill),
    rating,
    shownAt: at,
    ratedAt: at,
    utcOffset: 60,
  });
  await recordReview(event, card);
}

const start = (at: Date) => readStart(at, "account-1", TZ);

beforeEach(() => clearAccountData());

describe("KIND-7: an item's skills", () => {
  it("come from its kind: two for a word, one for the others, none for an unknown kind", () => {
    const row = (kind: string) => ({ feedId: "f", itemId: "a/b", kind });
    expect(skillsOf(row("vocab"))).toEqual(["f/a/b/understand", "f/a/b/produce"]);
    expect(skillsOf(row("concept"))).toEqual(["f/a/b/recall"]);
    expect(skillsOf(row("quote"))).toEqual(["f/a/b/resurface"]);
    expect(skillsOf(row("lesson"))).toEqual(["f/a/b/study"]);
    expect(skillsOf(row("video"))).toEqual([]);
  });

  it("are practised by a lesson with a word's first direction (VOC-5)", () => {
    for (const id of ["a", "b", "c", "d", "e"]) expect(firstSkillOf(word(id, 0))).toBe(first(id));
    expect(firstSkillOf({ feedId: "f", itemId: "a", kind: "concept" })).toBe("f/a/recall");
  });
});

describe("VOC-3, SCH-8: words on Today", () => {
  it("count one direction a day, and the second one from the next day on", async () => {
    await addWords([word("a", 0), word("b", 1)]);
    expect(await start(now)).toMatchObject({ due: 0, newToday: 2 });
    await rate(first("a"), now);
    expect(await start(now)).toMatchObject({ due: 0, newToday: 1 });
    expect(await start(tomorrow)).toMatchObject({ due: 0, newToday: 2 });
  });
});

describe("CRS-4, VOC-5: words a lesson practises", () => {
  it("wait in both directions until it is finished", async () => {
    const lesson = word("l", 0, {
      kind: "lesson",
      policy: "study",
      content: { title: "In the kitchen", steps: [{ type: "practice", item: "a" }] },
    });
    await addWords([lesson, word("a", 1), word("b", 2)]);
    const [sources, items] = await Promise.all([
      deviceDb().sources.toArray(),
      deviceDb().items.toArray(),
    ]);
    expect([...gatingLessons(sources, items, []).keys()].sort()).toEqual(
      [first("a"), second("a")].sort(),
    );
    expect((await start(now)).newToday).toBe(1);
    expect(statusOf(word("a", 1), await readProgress(now), now, TZ)).toEqual({
      policy: "memorize",
      gatedBy: "In the kitchen",
    });
  });
});

describe("SEARCH-13: a word's status", () => {
  it("says where each direction stands", async () => {
    await addWords([word("a", 0)]);
    await rate(skillId(FEED, "a", "produce"), now);
    expect(statusOf(word("a", 0), await readProgress(now), now, TZ)).toMatchObject({
      policy: "memorize",
      skills: [
        { skillId: "words/a/understand", state: "new" },
        { skillId: "words/a/produce", state: "later" },
      ],
    });
  });
});

describe("STAT-8, STAT-10: words in the statistics", () => {
  it("count once by source, and with both directions in the forecast", async () => {
    await addWords([word("a", 0), word("b", 1), word("c", 2)]);
    await rate(first("a"), now);
    await rate(second("a"), now);
    await rate(first("b"), now);
    for (const skill of [first("a"), second("a")]) {
      await deviceDb().cards.update(skill, { dueAt: tomorrow });
    }
    const statistics = await readStatistics(now, TZ);
    expect(statistics?.sources).toEqual([
      { feedId: FEED, title: "Words", known: 1, learning: 1, notStarted: 1 },
    ]);
    expect(statistics?.forecast[0]).toEqual({ day: "2026-12-29", count: 2 });
  });
});

describe("UPD-9 to UPD-11: a changed word", () => {
  const before = [word("a", 0)];
  const after = [
    word("a", 0, {
      revision: "sha256:new",
      content: { ...word("a", 0).content, word: "other", translation: "Anderes" },
    }),
  ];

  it("is a big change with a card in either direction, and starts over in both", async () => {
    expect(pendingUpdate("v2", before, after, new Set()).big).toBe(0);
    for (const direction of ["understand", "produce"]) {
      const cards = new Set([skillId(FEED, "a", direction)]);
      expect(pendingUpdate("v2", before, after, cards).big).toBe(1);
      const [changed] = describeChanges(FEED, "v1", "v2", before, after, cards).changed;
      expect(changed).toMatchObject({ big: true, canStartOver: true });
    }

    await addWords(before);
    await rate(first("a"), now);
    const cards = new Set([first("a")]);
    await acceptUpdate(
      describeChanges(FEED, "v1", "v2", before, after, cards),
      new Set(["a"]),
      now,
      { accept: async () => true },
      deviceDb(),
      async () => 0,
      async () => {},
    );
    const resets = await deviceDb().resetEvents.toArray();
    expect(resets.map(({ skillId, revision }) => ({ skillId, revision }))).toEqual([
      { skillId: "words/a/understand", revision: "sha256:new" },
      { skillId: "words/a/produce", revision: "sha256:new" },
    ]);
    expect(await deviceDb().cards.count()).toBe(0);
  });
});
