import {
  createScheduler,
  firstDirection,
  otherDirection,
  RATINGS,
  type Rating,
  rateAndRecord,
} from "@notablia/scheduler";
import { beforeEach, describe, expect, it } from "vitest";
import { firstSkillOf, skillsOf } from "@/kinds";
import { acceptUpdate, describeChanges } from "./changes";
import { gatingLessons } from "./courses";
import { closeDeviceDb, deviceDb, type ItemRow, SOURCE_DEFAULTS, skillId } from "./db";
import { clearAccountData, recordMarks, recordReview } from "./device-data";
import { markItems } from "./item-actions";
import { finishLesson, openLesson, rateStep } from "./lesson";
import { readProgress, statusOf } from "./search";
import { checkAnswer, markShown, openSession, rateShown, showNext } from "./session";
import { readStart } from "./start";
import { pendingUpdate } from "./updates";

// An item with several skills: a word has two (VOC-1). Everything that reads
// an item's skills, with words.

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

describe("VOC-32: marking both directions and taking them back", () => {
  it("replaces eight new words so ten are rated, also keeping the right daily count after restart", async () => {
    const words = Array.from({ length: 20 }, (_, i) => word(`word-${i}`, i));
    await addWords(words);
    let learning = await openSession(scheduler, now, TZ, "account-1");
    for (const item of words.slice(0, 8)) {
      const shown = showNext(learning, now);
      if (!shown) throw new Error("expected a replacement word");
      expect(shown.pick.skillId).toBe(first(item.itemId));
      learning = await markShown(learning, shown, now);
    }
    const learned = [];
    for (let shown = showNext(learning, now); shown; shown = showNext(learning, now)) {
      learned.push(shown.pick.skillId);
      learning = await rateShown(learning, shown, RATINGS.easy, { shownAt: now, ratedAt: now });
    }
    expect(learned).toEqual(words.slice(8, 18).map(({ itemId }) => first(itemId)));
    expect(learning.session.shown).toBe(10);
    expect(await deviceDb().markEvents.count()).toBe(16);
    closeDeviceDb();
    expect(await start(now)).toMatchObject({ newToday: 0, newUsedUp: true, answeredToday: true });
    const resumed = await openSession(scheduler, now, TZ, "account-1");
    expect(showNext(resumed, now)).toBeNull();
  });

  it("UPD-9 to UPD-11: a rewritten marked word starts over only when asked, and both skills are taken back", async () => {
    const before = word("a", 0);
    const after = word("a", 0, {
      revision: "sha256:new",
      content: { word: "five", translation: "Fünf", language: "en", translationLanguage: "de" },
    });
    await addWords([before]);
    await rate(first("a"), now);
    const skills = skillsOf(before);
    await recordMarks([{ skills: skills, revision: before.revision }], "mark", now);
    const marks = new Set(skills);
    const cards = new Set([first("a")]);
    expect(pendingUpdate("v2", [before], [after], cards, marks).big).toBe(0);
    const changes = describeChanges(FEED, "v1", "v2", [before], [after], cards, marks);
    expect(changes.changed[0]).toMatchObject({ big: false, canStartOver: true });
    await acceptUpdate(
      changes,
      new Set(["a"]),
      tomorrow,
      { accept: async () => true },
      deviceDb(),
      async () => {},
      async () => {},
    );
    expect(
      (await deviceDb().markEvents.toArray())
        .filter(({ kind }) => kind === "unmark")
        .map(({ skillId }) => skillId)
        .sort(),
    ).toEqual([...skills].sort());
    expect(await deviceDb().cards.count()).toBe(0);
    expect(await deviceDb().resetEvents.count()).toBe(2);
  });

  it("marks the second direction, and a waiting second direction stays held after Learn again", async () => {
    await addWords([word("second", 0), word("waiting", 1)]);
    await rate(first("second"), now);
    await rate(first("waiting"), tomorrow);
    const learning = await openSession(scheduler, tomorrow, TZ, "account-1");
    const shown = showNext(learning, tomorrow);
    expect(shown?.pick.skillId).toBe(second("second"));
    if (!shown) throw new Error("expected the second direction");
    await markShown(learning, shown, tomorrow);
    expect((await deviceDb().markEvents.toArray()).map(({ skillId }) => skillId).sort()).toEqual(
      [first("second"), second("second")].sort(),
    );
    await recordMarks(
      [{ skills: [first("waiting"), second("waiting")], revision: "sha256:waiting" }],
      "mark",
      tomorrow,
    );
    const marked = await start(tomorrow);
    expect(marked.newToday).toBe(0);
    expect(marked.forecast.reduce((count, day) => count + day.count, 0)).toBe(0);
    expect(marked.sources[0]?.states?.known).toBe(2);

    const after = new Date(tomorrow.getTime() + 1000);
    await markItems([word("waiting", 1)], "unmark", after);
    expect((await start(after)).newToday).toBe(0);
    const dayAfter = new Date("2026-12-30T10:00:00Z");
    expect((await start(dayAfter)).newToday).toBe(1);
  });
});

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

describe("VOC-3, VOC-6, VOC-11, VOC-12: words in a session", () => {
  const session = (at: Date) => openSession(scheduler, at, TZ, "account-1");

  it("shows a new word's first direction as a flip card, and the second one the next day", async () => {
    await addWords([word("a", 0)]);
    let learning = await session(now);
    const shown = showNext(learning, now);
    expect(shown).toMatchObject({ item: { kind: "vocab", skillId: first("a") }, way: "flip" });
    if (!shown) throw new Error("nothing shown");
    learning = await rateShown(learning, shown, RATINGS.easy, { shownAt: now, ratedAt: now });
    expect(showNext(learning, now)).toBeNull();
    expect(showNext(await session(now), now)).toBeNull();
    const next = showNext(await session(tomorrow), tomorrow);
    expect(next).toMatchObject({ item: { skillId: second("a") }, way: "flip" });
  });

  it("asks to type or say some of the words to produce, never those to understand, and to say a sentence but never to type it", async () => {
    const ids = Array.from({ length: 30 }, (_, i) => `w${i}`);
    const sentences = ids.map((id) => `s-${id}`);
    const content = { ...word("s", 0).content, word: "How do you do?" };
    await addWords([
      ...ids.map((id, i) => word(id, i)),
      ...sentences.map((id, i) => word(id, 30 + i, { content })),
    ]);
    const ways = async (direction: string, of: string[]) => {
      const found = new Set<string>();
      for (const id of of) {
        await deviceDb().cards.clear();
        await rate(skillId(FEED, id, direction), now, RATINGS.again);
        const shown = showNext(await session(tomorrow), tomorrow);
        expect(shown?.item.skillId).toBe(skillId(FEED, id, direction));
        found.add(shown && "way" in shown ? shown.way : "");
      }
      return found;
    };
    expect(await ways("produce", ids)).toEqual(new Set(["flip", "type", "speak"]));
    expect(await ways("understand", ids)).toEqual(new Set(["flip"]));
    expect(await ways("produce", sentences)).toEqual(new Set(["flip", "speak"]));
  });

  it("knows the other words of the same source that fit", async () => {
    await addWords([word("fault", 0), word("mistake", 1)]);
    const learning = await session(now);
    const item = learning.items.get(skillId(FEED, "mistake", "produce"));
    if (item?.kind !== "vocab") throw new Error("no word");
    expect(checkAnswer(learning, item, ["fault"])).toEqual({
      verdict: "other",
      other: { word: "fault", startsWith: "m" },
    });
    expect(checkAnswer(learning, item, ["Mistake"])).toEqual({ verdict: "right" });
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

    // The lesson practises the first direction; the second one follows (VOC-4).
    const run = await openLesson(scheduler, FEED, "l", "learn");
    if (!run) throw new Error("no lesson");
    expect(run.queue).toMatchObject([{ kind: "practice", item: { skillId: first("a") } }]);
    const rated = rateStep(run, RATINGS.easy, { shownAt: now, ratedAt: now });
    expect(await finishLesson(rated, now)).toBe(1);
    expect((await deviceDb().cards.toArray()).map((card) => card.cardId)).toEqual([first("a")]);
    expect((await start(tomorrow)).newToday).toBe(2);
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
    const page = await start(now);
    expect(page.sources[0]?.states).toEqual({
      known: 1,
      learning: 1,
      notStarted: 1,
    });
    expect(page.forecast[0]).toEqual({ day: "2026-12-29", count: 2 });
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
    // Both have the same time, so their random IDs decide their order.
    expect(resets.map(({ skillId, revision }) => `${skillId} ${revision}`).sort()).toEqual([
      "words/a/produce sha256:new",
      "words/a/understand sha256:new",
    ]);
    expect(await deviceDb().cards.count()).toBe(0);
  });
});
