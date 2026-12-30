import type { Card } from "@notablia/scheduler";
import { beforeEach, describe, expect, it } from "vitest";
import { skillsOf } from "@/kinds";
import { deviceDb, type ItemRow, SOURCE_DEFAULTS, type SourceRow } from "./db";
import { clearAccountData } from "./device-data";
import { search, searchIndex, searchTerms, statusOf } from "./search";
import {
  browsePlace,
  browseRows,
  filterSourceRows,
  listableItems,
  readBrowseStatus,
  sourceItems,
} from "./source-items";
import { ALL_BROWSE_KINDS, BROWSE_FIXTURE, rated, wordRow } from "./source-items.sample";
import { startSources } from "./start";

const now = new Date("2026-12-30T12:00:00Z");
/** Long enough to count as known (STAT-10). */
const known = async (cardId: string): Promise<Card> => ({
  ...(await rated(cardId, now)),
  scheduledDays: 30,
});
const source: SourceRow = {
  ...BROWSE_FIXTURE,
  url: null,
  author: null,
  homepage: null,
  description: null,
  license: null,
  credits: null,
  itemCount: 0,
  addedAt: now,
  ...SOURCE_DEFAULTS,
  origin: null,
};
const ids = (rows: readonly { item: ItemRow }[]) => rows.map(({ item }) => item.itemId);

beforeEach(() => clearAccountData());

describe("SRC-28 to SRC-35: the source list", () => {
  it("includes all supported kinds except lessons, and distinguishes lesson-only and unknown-only sources", () => {
    const listed = listableItems(ALL_BROWSE_KINDS);
    expect(listed.items.map((item) => item.kind)).toEqual([
      "vocab",
      "quote",
      "concept",
      "command",
      "list",
      "comparison",
      "diagram",
    ]);
    expect(listableItems(ALL_BROWSE_KINDS.filter(({ policy }) => policy === "study"))).toEqual({
      items: [],
      unsupported: false,
    });
    expect(listableItems(ALL_BROWSE_KINDS.slice(-1))).toEqual({ items: [], unsupported: true });
    const quotes = listed.items.filter(({ kind }) => kind === "quote");
    expect(browseRows(quotes, new Map()).hasStates).toBe(false);
  });

  it("lists only the source and computes the same totals as Library, including one known direction", async () => {
    const words = Array.from({ length: 6000 }, (_, position) => wordRow(position));
    const device = [...words.toReversed(), { ...wordRow(0), feedId: "other" }];
    const cards = await Promise.all(
      [...skillsOf(wordRow(0)), ...skillsOf(wordRow(1)).slice(0, 1)].map(known),
    );
    cards.push(await known("other/word-2/understand"));
    const ordered = sourceItems(BROWSE_FIXTURE.feedId, device);
    const byId = new Map(cards.map((card) => [card.cardId, card]));
    const listed = browseRows(ordered, byId);
    expect(ordered.map(({ position }) => position)).toEqual(words.map(({ position }) => position));
    expect(listed.counts).toEqual({ notStarted: 5998, learning: 1, known: 1 });
    expect(listed.counts).toEqual(startSources([source], ordered, now, [], cards)[0]?.states);
    expect(ids(filterSourceRows(listed.rows, BROWSE_FIXTURE, "GRUNDL", "known"))).toEqual([
      "word-0",
    ]);
    expect(ids(filterSourceRows(listed.rows, BROWSE_FIXTURE, "", "learning"))).toEqual(["word-1"]);
  });

  it("counts as Library does, also with cards of items that are now for reference or unknown", async () => {
    const cards = await Promise.all(
      ALL_BROWSE_KINDS.flatMap(skillsOf)
        .concat(`${BROWSE_FIXTURE.feedId}/unknown/recall`)
        .map(known),
    );
    const listed = browseRows(
      listableItems(ALL_BROWSE_KINDS).items,
      new Map(cards.map((card) => [card.cardId, card])),
    );
    expect(listed.counts).toEqual({ notStarted: 0, learning: 0, known: 3 });
    expect(listed.counts).toEqual(
      startSources([source], ALL_BROWSE_KINDS, now, [], cards)[0]?.states,
    );
    expect(listed.rows.filter(({ state }) => state === null)).toHaveLength(4);
  });

  it("SCH-26, VOC-32: counts a marked word as known, and one marked in one direction as Library does", async () => {
    const words = [wordRow(0), wordRow(1), wordRow(2), wordRow(3)];
    const [both, oneNew, oneKnown] = words.map(skillsOf) as [string[], string[], string[]];
    // Older events can mark a word in one direction only.
    const marked = new Set([...both, ...oneNew.slice(0, 1), ...oneKnown.slice(0, 1)]);
    const cards = await Promise.all(oneKnown.slice(1).map(known));
    const progress = { cards: new Map(cards.map((card) => [card.cardId, card])), marked };
    const listed = browseRows(words, progress.cards, marked);
    expect(listed.rows.map(({ state }) => state)).toEqual([
      "known",
      "learning",
      "known",
      "notStarted",
    ]);
    expect(listed.counts).toEqual(
      startSources([source], words, now, [], cards, [], marked)[0]?.states,
    );
    expect(ids(filterSourceRows(listed.rows, BROWSE_FIXTURE, "", "known"))).toEqual([
      "word-0",
      "word-2",
    ]);
    // The opened item says "Never asked again" only for a word marked both ways.
    const statuses = await Promise.all(
      words.map(async (item) =>
        statusOf(item, await readBrowseStatus(item, words, progress), now, "UTC"),
      ),
    );
    expect(statuses.map((status) => "marked" in status)).toEqual([true, false, false, false]);
  });

  it("keeps an item's searchable words until its content or its source's title changes", () => {
    const item = wordRow(3);
    const first = searchTerms(BROWSE_FIXTURE, item);
    expect(searchTerms(BROWSE_FIXTURE, { ...item, position: 9 })).toBe(first);
    const edited = { ...item, revision: "edited", content: { ...item.content, word: "anew" } };
    expect(searchTerms(BROWSE_FIXTURE, edited)?.words).toContain("anew");
    const renamed = { ...BROWSE_FIXTURE, title: "Renamed" };
    expect(searchTerms(renamed, edited)?.words).toContain("renamed");
  });

  it("matches the same text as Search, including notes, without sorting or changing totals", () => {
    const { rows, counts } = browseRows(listableItems(ALL_BROWSE_KINDS).items, new Map());
    const searchRows = searchIndex(
      [BROWSE_FIXTURE],
      rows.map(({ item }) => item),
    );
    for (const text of ["a book", "GRUNDL", "read", "find ls", "notebook", "proxy", "xyz"]) {
      const found = filterSourceRows(rows, BROWSE_FIXTURE, text, "all");
      const keys = new Set(ids(search(searchRows, text, "all")));
      expect(ids(found)).toEqual(ids(rows).filter((id) => keys.has(id)));
    }
    expect(counts).toEqual({ notStarted: 3, learning: 0, known: 0 });
    expect(ids(filterSourceRows(rows, BROWSE_FIXTURE, "", "notStarted"))).toEqual([
      "word-0",
      "concept",
      "command",
    ]);
  });

  it("changes the opened quote's status across 04:00 without changing its row", async () => {
    const quote = ALL_BROWSE_KINDS[1];
    if (!quote) throw new Error("Missing quote");
    const db = deviceDb();
    const shownAt = new Date("2026-12-30T03:30:00Z");
    await db.resurfaceEvents.put({
      id: "feedback",
      skillId: `${quote.feedId}/${quote.itemId}/resurface`,
      revision: quote.revision,
      shownAt,
      givenAt: shownAt,
      utcOffset: 0,
      feedback: "fine",
    });
    const before = new Date("2026-12-30T03:59:00Z");
    const after = new Date("2026-12-30T04:00:00Z");
    const progress = await readBrowseStatus(quote, [], { cards: new Map() });
    expect(statusOf(quote, progress, before, "UTC")).toEqual({
      policy: "resurface",
      daysAgo: 0,
    });
    expect(statusOf(quote, progress, after, "UTC")).toEqual({
      policy: "resurface",
      daysAgo: 1,
    });
    expect(browseRows([quote], new Map()).rows).toEqual([
      { item: quote, state: null, marked: false, startable: false },
    ]);
  });

  it("steps from a changed item that leaves the state, and from its new position when reordered", async () => {
    const words = [wordRow(0), wordRow(1), wordRow(2)];
    const active = wordRow(1);
    const card = await rated(`${active.feedId}/${active.itemId}/understand`, now);
    const { rows } = browseRows(words, new Map([[card.cardId, card]]));
    const notStarted = filterSourceRows(rows, BROWSE_FIXTURE, "", "notStarted");
    expect(browsePlace(active, notStarted)).toMatchObject({
      number: 2,
      total: 3,
      previous: { itemId: "word-0" },
      next: { itemId: "word-2" },
    });
    expect(browsePlace({ ...active, position: 3 }, notStarted)).toMatchObject({
      number: 3,
      total: 3,
      previous: { itemId: "word-2" },
      next: undefined,
    });
    expect(ids(notStarted)).toEqual(["word-0", "word-2"]);
  });
});
