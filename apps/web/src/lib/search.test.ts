import { createScheduler, RATINGS, rateAndRecord, recordFeedback } from "@notablia/scheduler";
import { beforeEach, describe, expect, it } from "vitest";
import {
  deviceDb,
  type HistoryRow,
  type ItemRow,
  recallSkill,
  resurfaceSkill,
  SOURCE_DEFAULTS,
  type SourceRow,
} from "./db";
import { clearAccountData } from "./device-data";
import {
  browse,
  lastShown,
  type PolicyFilter,
  readHistory,
  recordOpened,
  search,
  searchIndex,
  statusOf,
} from "./search";

const TZ = "Europe/Berlin";
const scheduler = await createScheduler();
const now = new Date("2026-12-11T10:00:00Z");

function source(feedId: string, title: string): SourceRow {
  return {
    feedId,
    url: `https://example.com/${feedId}.json`,
    versionId: `${feedId}-v1`,
    title,
    author: null,
    homepage: null,
    description: null,
    license: null,
    credits: null,
    itemCount: 0,
    origin: null,
    addedAt: now,
    ...SOURCE_DEFAULTS,
  };
}

let position = 0;
function concept(itemId: string, term: string, body: string, policy = "memorize"): ItemRow {
  return {
    feedId: "a",
    itemId,
    position: position++,
    revision: `sha256:${itemId}`,
    kind: "concept",
    policy,
    content: { term, body },
    url: null,
  };
}

function quote(itemId: string, text: string, title: string, author: string, note: string | null) {
  return {
    ...concept(itemId, "", "", "resurface"),
    kind: "quote",
    content: { text, work: { type: "book", title, author }, note },
  };
}

const SOURCES = [source("a", "Security notes")];
const ITEMS: ItemRow[] = [
  concept(
    "git-undo",
    "git: undo things",
    "| Command | Does |\n| --- | --- |\n| `git reset --soft HEAD~1` | Undo the last commit |",
    "reference",
  ),
  concept(
    "http",
    "HTTP status codes",
    "| 401 | Unauthorized |\n| --- | --- |\n| 403 | Forbidden |",
    "reference",
  ),
  concept("digits", "Digits", "Numbers such as **42**."),
  concept("cafe", "Café culture", "Coffee in Vienna."),
  concept(
    "access",
    "Broken access control",
    "Acting outside your permissions, like a git push to main.",
  ),
  quote(
    "seneca",
    "Everywhere means *nowhere*.",
    "Moral Letters to Lucilius",
    "Seneca",
    "Letter 2.",
  ),
];

const index = () => searchIndex(SOURCES, ITEMS);
const names = (entries: { name: string }[]) => entries.map((entry) => entry.name);
const find = (query: string, filter: PolicyFilter = "all") => names(search(index(), query, filter));

describe("SEARCH-1: what Search covers", () => {
  it("covers every item the app learns, of every policy", () => {
    expect(index()).toHaveLength(ITEMS.length);
  });

  it("leaves out items of a kind or policy the app doesn't know, and of sources not on the device", () => {
    const unknown = [
      { ...concept("video", "A film", "About it"), kind: "video" },
      concept("odd", "Odd", "A concept that resurfaces", "resurface"),
      { ...concept("gone", "Gone", "From a removed source"), feedId: "b" },
    ];
    expect(searchIndex(SOURCES, [...ITEMS, ...unknown])).toHaveLength(ITEMS.length);
  });
});

describe("SEARCH-2, SEARCH-3: matching", () => {
  it("ignores case and accents", () => {
    expect(find("CAFE")).toEqual(["Café culture"]);
    expect(find("café")).toEqual(["Café culture"]);
  });

  it("matches the start of words, not the middle", () => {
    expect(find("git")).toEqual(["git: undo things", "Broken access control"]);
    expect(find("it")).toEqual([]);
  });

  it("needs every word of the query", () => {
    expect(find("git und")).toEqual(["git: undo things"]);
    expect(find("git coffee")).toEqual([]);
  });

  it("searches a body's text without its Markdown, a table's cells included", () => {
    expect(find("unauthorized")).toEqual(["HTTP status codes"]);
    expect(find("42")).toEqual(["Digits"]);
    expect(find("head")).toEqual(["git: undo things"]);
  });

  it("searches a quote's text, work, author and note, and every item's source", () => {
    expect(find("nowhere")).toEqual(["Moral Letters to Lucilius"]);
    expect(find("seneca")).toEqual(["Moral Letters to Lucilius"]);
    expect(find("letter 2")).toEqual(["Moral Letters to Lucilius"]);
    expect(find("security")).toHaveLength(ITEMS.length);
  });

  it("matches every item with an empty query", () => {
    expect(find("  ")).toHaveLength(ITEMS.length);
  });
});

describe("SEARCH-4: the policy filter", () => {
  it("keeps only items of the chosen policy", () => {
    expect(find("", "reference")).toEqual(["git: undo things", "HTTP status codes"]);
    expect(find("", "resurface")).toEqual(["Moral Letters to Lucilius"]);
    expect(find("git", "memorize")).toEqual(["Broken access control"]);
  });
});

describe("SEARCH-5: the order", () => {
  it("puts name matches first, then the rest, each by name ignoring case and accents", () => {
    const items = [
      concept("z", "zebra", "Mentions apple."),
      concept("b", "Äpfel", "Fruit."),
      concept("a", "apple", "Fruit."),
      concept("c", "Banana", "Not an apple."),
    ];
    // Ä sorts as A: "apf" before "app".
    expect(names(search(searchIndex(SOURCES, items), "ap", "all"))).toEqual([
      "Äpfel",
      "apple",
      "Banana",
      "zebra",
    ]);
  });
});

describe("SEARCH-6: speed", () => {
  it("searches 10,000 items within 100 ms", () => {
    const words = [
      "spaced",
      "repetition",
      "memory",
      "review",
      "commit",
      "status",
      "access",
      "quote",
    ];
    const many = Array.from({ length: 10_000 }, (_, i) =>
      concept(
        `i${i}`,
        `Term ${i} ${words[i % words.length]}`,
        `${words.join(" ")} item ${i}, with **some** text and a [link](https://example.com/${i}).`,
      ),
    );
    const big = searchIndex(SOURCES, many);
    const times = ["s", "spa rep", "commit 99", "nothing"].map((query) => {
      const started = performance.now();
      search(big, query, "all");
      return performance.now() - started;
    });
    expect(Math.max(...times)).toBeLessThan(100);
  });
});

describe("SEARCH-8, SEARCH-9: before a query", () => {
  const opened = (...itemIds: string[]): HistoryRow[] =>
    itemIds.map((itemId, i) => ({ feedId: "a", itemId, openedAt: new Date(now.getTime() - i) }));

  it("shows the recently opened items, newest first, under All", () => {
    expect(browse(index(), "all", opened("seneca", "digits"))).toMatchObject({ kind: "recent" });
    expect(names(browse(index(), "all", opened("seneca", "digits")).entries)).toEqual([
      "Moral Letters to Lucilius",
      "Digits",
    ]);
  });

  it("shows the reference items by name before anything was opened", () => {
    const first = browse(index(), "all", []);
    expect(first.kind).toBe("first");
    expect(names(first.entries)).toEqual(["git: undo things", "HTTP status codes"]);
  });

  it("shows every item of a chosen policy by name", () => {
    const memorize = browse(index(), "memorize", opened("seneca"));
    expect(memorize.kind).toBe("policy");
    expect(names(memorize.entries)).toEqual(["Broken access control", "Café culture", "Digits"]);
  });
});

describe("SEARCH-13: an opened item's status", () => {
  const progress = (cards = new Map(), shown = new Map(), gates = new Map<string, string>()) => ({
    cards,
    lastShown: shown,
    lessons: new Map(),
    gates,
  });

  it("says a reference item never comes up in sessions", () => {
    expect(statusOf(concept("r", "R", "B", "reference"), progress(), now, TZ)).toEqual({
      policy: "reference",
    });
  });

  it("says when a memorized item is new, due, or next due", () => {
    const item = concept("m", "M", "B");
    const skillId = recallSkill("a", "m");
    expect(statusOf(item, progress(), now, TZ)).toEqual({
      policy: "memorize",
      skills: [{ skillId, state: "new" }],
    });

    const { card } = rateAndRecord(scheduler, {
      skillId,
      revision: "sha256:m",
      card: undefined,
      rating: RATINGS.good,
      shownAt: now,
      ratedAt: now,
      utcOffset: 60,
    });
    const cards = new Map([[card.cardId, card]]);
    expect(statusOf(item, progress(cards), now, TZ)).toMatchObject({
      policy: "memorize",
      skills: [{ skillId, state: "later", next: { when: "today" } }],
    });
    const later = new Date(card.dueAt.getTime() + 60_000);
    expect(statusOf(item, progress(cards), later, TZ)).toEqual({
      policy: "memorize",
      skills: [{ skillId, state: "due" }],
    });
  });

  it("SCH-31: says a marked word is never asked again, once for both directions", () => {
    const word = {
      ...concept("seven", "", ""),
      kind: "vocab",
      content: {
        word: "seven",
        translation: "sieben",
        language: "en",
        translationLanguage: "de",
      },
    };
    const skills = ["a/seven/understand", "a/seven/produce"];
    const marked = (ids: string[]) => ({ ...progress(), marked: new Set(ids) });
    expect(statusOf(word, marked(skills), now, TZ)).toEqual({ marked: true });
    expect(statusOf(word, marked(["a/other/recall"]), now, TZ)).toMatchObject({
      policy: "memorize",
      skills: [{ state: "new" }, { state: "new" }],
    });
  });

  it("says how many learning days ago a quote came back, or that it hasn't yet", () => {
    const item = quote("q", "Text", "Book", "Author", null);
    expect(statusOf(item, progress(), now, TZ)).toEqual({ policy: "resurface", daysAgo: null });
    const feedback = (shownAt: Date) =>
      recordFeedback({
        skillId: resurfaceSkill("a", "q"),
        revision: "sha256:q",
        feedback: "fine",
        shownAt,
        givenAt: shownAt,
        utcOffset: 60,
      });
    // Before 4:00 the day before counts as that day (SCH-4): three learning days ago.
    const shown = lastShown([
      feedback(new Date("2026-12-01T09:00:00Z")),
      feedback(new Date("2026-12-08T02:00:00Z")),
    ]);
    expect(statusOf(item, progress(new Map(), shown), now, TZ)).toEqual({
      policy: "resurface",
      daysAgo: 4,
    });
    expect(
      statusOf(item, progress(new Map(), shown), new Date("2026-12-08T05:00:00Z"), TZ),
    ).toEqual({
      policy: "resurface",
      daysAgo: 1,
    });
  });
});

describe("SEARCH-13: an item waiting for its lesson", () => {
  it("says which lesson it comes with (CRS-4)", () => {
    const item = concept("m", "M", "B");
    const progress = {
      cards: new Map(),
      lastShown: new Map(),
      lessons: new Map(),
      gates: new Map([["a/m/recall", "How a card comes back"]]),
    };
    expect(statusOf(item, progress, now, TZ)).toEqual({
      policy: "memorize",
      gatedBy: "How a card comes back",
    });
  });
});

describe("SEARCH-12: the history of opened items", () => {
  beforeEach(async () => {
    await clearAccountData();
    await deviceDb().sources.bulkPut(SOURCES);
    await deviceDb().items.bulkPut(
      Array.from({ length: 12 }, (_, i) => concept(`i${i}`, `Term ${i}`, "Body")),
    );
  });

  const minute = (i: number) => new Date(now.getTime() + i * 60_000);
  const ids = (rows: HistoryRow[]) => rows.map((row) => row.itemId);

  it("keeps the 10 most recently opened items, newest first, each once", async () => {
    for (let i = 0; i < 12; i++) await recordOpened({ feedId: "a", itemId: `i${i}` }, minute(i));
    await recordOpened({ feedId: "a", itemId: "i5" }, minute(20));
    expect(ids(await readHistory())).toEqual([
      "i5",
      "i11",
      "i10",
      "i9",
      "i8",
      "i7",
      "i6",
      "i4",
      "i3",
      "i2",
    ]);
  });

  it("drops items that are no longer on the device", async () => {
    await recordOpened({ feedId: "a", itemId: "i0" }, minute(0));
    await recordOpened({ feedId: "a", itemId: "i1" }, minute(1));
    await deviceDb().items.delete(["a", "i1"]);
    expect(ids(await readHistory())).toEqual(["i0"]);
    expect(await deviceDb().searchHistory.count()).toBe(1);
  });

  it("is deleted with the rest of the device's data on sign-out (ACC-10)", async () => {
    await recordOpened({ feedId: "a", itemId: "i0" }, minute(0));
    await clearAccountData();
    expect(await readHistory()).toEqual([]);
  });
});
