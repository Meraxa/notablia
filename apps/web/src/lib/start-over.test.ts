import { type Card, recordStudy } from "@notablia/scheduler";
import { beforeEach, describe, expect, it } from "vitest";
import { skillsOf } from "@/kinds";
import { messages } from "@/messages/en";
import { deviceDb, type ItemRow, studySkill } from "./db";
import { clearAccountData, recordMarks } from "./device-data";
import { lossOf } from "./item-actions";
import { ALL_BROWSE_KINDS, BROWSE_FIXTURE, rated, wordRow } from "./source-items.sample";
import { canStartSourceOver, sourceLoss, startSourceOver } from "./start-over";

const { feedId } = BROWSE_FIXTURE;
const at = new Date("2026-12-28T10:00:00Z");
const now = new Date("2026-12-29T10:00:00Z");
const cardsOf = async (...items: ItemRow[]): Promise<Card[]> =>
  Promise.all(items.flatMap(skillsOf).map((id) => rated(id, at)));
const byId = (cards: readonly Card[]) => new Map(cards.map((card) => [card.cardId, card]));
const words = [0, 1, 2, 3].map(wordRow);
const [learned, marked, both, fresh] = words as [ItemRow, ItemRow, ItemRow, ItemRow];
const quote = ALL_BROWSE_KINDS.find(({ itemId }) => itemId === "quote") as ItemRow;
const lesson = ALL_BROWSE_KINDS.find(({ itemId }) => itemId === "lesson") as ItemRow;

beforeEach(() => clearAccountData());

describe("SRC-47, SRC-49: what starts over with a source", () => {
  it("is offered for a schedule or a finished lesson, and not for marks or quotes alone", async () => {
    const cards = byId(await cardsOf(learned));
    expect(canStartSourceOver(words, { cards }, 0)).toBe(true);
    expect(canStartSourceOver([lesson], { cards: new Map() }, 1)).toBe(true);
    expect(canStartSourceOver(words, { cards: new Map() }, 0)).toBe(false);
    const own = new Set(skillsOf(learned));
    expect(canStartSourceOver(words, { cards, marked: own }, 0)).toBe(false);
    // A card from when it was still to memorize doesn't count (KIND-8).
    expect(canStartSourceOver([{ ...learned, policy: "reference" }], { cards }, 0)).toBe(false);
    expect(canStartSourceOver([quote], { cards: byId(await cardsOf(quote)) }, 0)).toBe(false);
  });

  it("records resets of learned items and finished lessons, and touches nothing else", async () => {
    const db = deviceDb();
    const other = { ...wordRow(9), feedId: "other" };
    await db.items.bulkAdd([...words, quote, lesson, other]);
    const cards = await cardsOf(learned, both, other);
    await db.cards.bulkAdd(cards);
    await recordMarks(
      [marked, both].map((item) => ({ skills: skillsOf(item), revision: item.revision })),
      "mark",
      at,
    );
    const feedback = { feedback: "more" as const, shownAt: at, givenAt: at, utcOffset: 0 };
    await db.resurfaceEvents.add({
      ...{ id: "f1", skillId: skillsOf(quote)[0] ?? "", revision: "quote" },
      ...feedback,
    });
    await db.studyEvents.add(
      recordStudy({
        ...{ skillId: studySkill(feedId, "lesson"), revision: "old", studiedAt: at, utcOffset: 0 },
      }),
    );
    const know = { cards: byId(cards), marked: new Set([marked, both].flatMap(skillsOf)) };
    expect(sourceLoss([...words, quote, lesson], know, 1)).toEqual({
      schedules: 1,
      lessons: 1,
      marks: 2,
    });

    await startSourceOver(feedId, now);
    const resets = await db.resetEvents.toArray();
    expect(resets.map(({ skillId, revision }) => [skillId, revision]).sort()).toEqual(
      [
        ...skillsOf(learned).map((id) => [id, "word-0"]),
        [studySkill(feedId, "lesson"), "lesson"],
      ].sort(),
    );
    // A marked word keeps its schedule for when it is taken back.
    expect((await db.cards.toArray()).map(({ cardId }) => cardId).sort()).toEqual(
      [...skillsOf(both), ...skillsOf(other)].sort(),
    );
    expect(await db.marked.count()).toBe(4);
    expect(await db.resurfaceEvents.count()).toBe(1);

    // Nothing is left to start over, so once more records nothing.
    await startSourceOver(feedId, new Date(now.getTime() + 1000));
    expect(await db.resetEvents.count()).toBe(3);
  });
});

describe("SRC-48, SCH-33: the questions", () => {
  const { source, title, text } = messages.startOver;

  it("name each number, with one and with several", () => {
    expect(source.text({ schedules: 306, lessons: 3, marks: 40 })).toBe(
      "306 items lose their schedule and are new again. 3 finished lessons are unfinished again, so you start from the first one. 40 items you marked Never ask again stay as they are. This can't be undone.",
    );
    expect(source.text({ schedules: 1, lessons: 0, marks: 0 })).toBe(
      "1 item loses its schedule and is new again. This can't be undone.",
    );
    expect(text({ name: null, items: 23, schedules: 18, marks: 7 })).toBe(
      "All 23 are new again. 18 lose their schedule, and 7 are no longer marked Never ask again. This can't be undone.",
    );
    expect(text({ name: null, items: 2, schedules: 1, marks: 2 })).toBe(
      "All 2 are new again. 1 loses its schedule, and all 2 are no longer marked Never ask again. This can't be undone.",
    );
    expect(text({ name: null, items: 23, schedules: 23, marks: 0 })).toBe(
      "All 23 are new again. All 23 lose their schedule. This can't be undone.",
    );
    expect(text({ name: "one", items: 1, schedules: 1, marks: 0 })).toBe(
      "It's new again. It loses its schedule. This can't be undone.",
    );
    expect(text({ name: "one", items: 1, schedules: 0, marks: 1 })).toBe(
      "It's new again. It's no longer marked Never ask again. This can't be undone.",
    );
  });

  it("count the items that change, and name a single one", async () => {
    const cards = byId((await cardsOf(learned, both)).slice(1));
    const know = { cards, marked: new Set([marked, both].flatMap(skillsOf)) };
    const loss = lossOf([...words, quote], know);
    expect(loss).toEqual({ name: null, items: 3, schedules: 2, marks: 2 });
    expect(title(loss)).toBe("Start over with 3 items?");
    expect(title(lossOf([learned, fresh], know))).toBe("Start over with “thorough”?");
  });
});
