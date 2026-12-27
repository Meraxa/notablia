import { createScheduler } from "@notablia/scheduler";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { messages } from "@/messages/en";
import {
  type AcceptApi,
  acceptUpdate,
  describeChanges,
  loadChanges,
  putOff,
  type SourceChanges,
  startOverByDefault,
} from "./changes";
import { deviceDb, type ItemRow, SOURCE_DEFAULTS } from "./db";
import { clearAccountData, unsavedReviewCount } from "./device-data";
import type { SourcesApi } from "./downloads";
import { readStart } from "./start";

const scheduler = await createScheduler();
const now = new Date("2026-12-12T10:00:00Z");

function concept(itemId: string, body: string, policy = "memorize", term = itemId): ItemRow {
  return {
    feedId: "f",
    itemId,
    position: 0,
    revision: `sha256:${itemId}:${term}:${body}`,
    kind: "concept",
    policy,
    content: { term, body },
    url: null,
  };
}

function quote(itemId: string, text: string, author?: string): ItemRow {
  return {
    feedId: "f",
    itemId,
    position: 0,
    revision: `sha256:${itemId}:${text}:${author ?? ""}`,
    kind: "quote",
    policy: "resurface",
    content: { text, work: { type: "book", title: "Walden", ...(author ? { author } : {}) } },
    url: null,
  };
}

const rewrite = "Something else entirely, with none of the old words in it";

beforeEach(() => clearAccountData());

describe("UPD-8 to UPD-10: describing what an update changes", () => {
  const accepted = [
    concept("a", "The old explanation of alpha"),
    concept("b", "Beta, as it was"),
    concept("c", "Gamma"),
    concept("gone", "Away"),
    quote("q", "A quote"),
  ];
  const newest = [
    concept("a", rewrite),
    concept("b", "Beta, as it was, and more"),
    concept("c", "Gamma", "reference"),
    concept("new", "Fresh"),
    quote("q", "A quote", "Thoreau"),
  ];
  const changes = describeChanges("f", "v1", "v2", accepted, newest, new Set(["f/a/recall"]));

  it("lists new and removed items with their headlines and content", () => {
    expect(changes.added).toEqual([
      {
        itemId: "new",
        headline: "new",
        content: { kind: "concept", body: "Fresh", image: null, accept: [] },
      },
    ]);
    expect(changes.removed).toEqual([
      {
        itemId: "gone",
        headline: "gone",
        content: { kind: "concept", body: "Away", image: null, accept: [] },
      },
    ]);
    expect(changes).toMatchObject({ feedId: "f", fromVersionId: "v1", toVersionId: "v2" });
  });

  it("shows each changed field before and now, Markdown where the field is", () => {
    const b = changes.changed.find((item) => item.itemId === "b");
    expect(b?.fields).toEqual([
      {
        field: "body",
        before: { text: "Beta, as it was", markdown: true },
        after: { text: "Beta, as it was, and more", markdown: true },
      },
    ]);
    const q = changes.changed.find((item) => item.itemId === "q");
    expect(q?.fields).toEqual([
      {
        field: "work",
        before: { text: "Walden", markdown: false },
        after: { text: "Walden, Thoreau", markdown: false },
      },
    ]);
    expect(q?.headline).toBe("A quote");
  });

  it("shows a changed policy, and offers no Start over for it", () => {
    const c = changes.changed.find((item) => item.itemId === "c");
    expect(c).toMatchObject({
      fields: [],
      policy: { before: "memorize", after: "reference" },
      canStartOver: false,
    });
  });

  it("offers Start over only where the user has a card, on by default for big changes", () => {
    const a = changes.changed.find((item) => item.itemId === "a");
    expect(a).toMatchObject({
      big: true,
      canStartOver: true,
      skillIds: ["f/a/recall"],
      revision: newest[0]?.revision,
    });
    const b = changes.changed.find((item) => item.itemId === "b");
    expect(b).toMatchObject({ big: false, canStartOver: false });
    expect(startOverByDefault(changes)).toEqual(new Set(["a"]));
  });
});

describe("UPD-22: loading the changes of a source", () => {
  it("reads the newest version from the backend and compares it with the copy on the device", async () => {
    await deviceDb().sources.put({
      feedId: "f",
      url: "https://example.com/learn.json",
      versionId: "v1",
      title: "Notes",
      author: null,
      homepage: null,
      description: null,
      license: null,
      credits: null,
      itemCount: 1,
      origin: null,
      addedAt: now,
      ...SOURCE_DEFAULTS,
      update: { versionId: "v2", added: 1, changed: 0, removed: 0, big: 0 },
    });
    await deviceDb().items.put(concept("a", "Alpha"));
    const api: SourcesApi = {
      subscriptions: async () => ({ accepted: [], waiting: [] }),
      policies: async () => [],
      items: async (_feedId, versionId, offset) =>
        versionId === "v2" && offset === 0 ? [concept("a", "Alpha"), concept("b", "Beta")] : [],
    };
    const changes = await loadChanges("f", api);
    expect(changes?.added.map((item) => item.itemId)).toEqual(["b"]);
    expect(changes).toMatchObject({ fromVersionId: "v1", toVersionId: "v2" });
    expect(await loadChanges("missing", api)).toBeNull();
  });
});

describe("UPD-8: lists, comparisons and commands in words", () => {
  const item = (kind: string, revision: string, content: Record<string, unknown>): ItemRow => ({
    ...concept("x", ""),
    kind,
    revision,
    content,
  });
  const change = (kind: string, before: Record<string, unknown>, after: Record<string, unknown>) =>
    describeChanges("f", "1", "2", [item(kind, "a", before)], [item(kind, "b", after)], new Set())
      .changed[0]?.fields;

  it("shows entries one below the other, and whether their order matters", () => {
    const entries = [{ text: "One", detail: "First_one" }, { text: "Two" }];
    expect(
      change(
        "list",
        { title: "L", entries: [{ text: "One" }] },
        { title: "L", ordered: true, entries },
      ),
    ).toEqual([
      {
        field: "ordered",
        before: { text: "In no order", markdown: false, described: true },
        after: { text: "In an order", markdown: false, described: true },
      },
      {
        field: "entries",
        before: { text: "- One", markdown: true },
        after: { text: "- One: *First\\_one*\n- Two", markdown: true },
      },
    ]);
  });

  it("shows a comparison's statements with their sides, and a command's other forms", () => {
    const sides = ["A", "B"];
    expect(
      change(
        "comparison",
        { title: "C", sides, statements: [{ text: "s", side: "A" }] },
        { title: "C", sides: ["A", "D"], statements: [{ text: "s", side: "D" }] },
      ),
    ).toEqual([
      {
        field: "sides",
        before: { text: "A, B", markdown: false },
        after: { text: "A, D", markdown: false },
      },
      {
        field: "statements",
        before: { text: "- s: *A*", markdown: true },
        after: { text: "- s: *D*", markdown: true },
      },
    ]);
    expect(
      change(
        "command",
        { task: "t", command: "ls" },
        { task: "t", command: "ls", accept: ["ls .", "ls ./"] },
      ),
    ).toEqual([
      {
        field: "accept",
        before: null,
        after: { text: "ls .\nls ./", markdown: false, code: true },
      },
    ]);
  });

  it("shows a diagram's boxes, arrows and what it asks for, also without hide", () => {
    const boxes = ["App", "CDN"];
    const to = { from: "App", to: "CDN" };
    expect(
      change(
        "diagram",
        { title: "D", type: "flow", boxes, arrows: [to] },
        { title: "D", type: "flow", boxes, arrows: [{ ...to, text: "a_b" }], hide: ["CDN"] },
      ),
    ).toEqual([
      {
        field: "arrows",
        before: { text: "- App → CDN", markdown: true },
        after: { text: "- App → CDN: a\\_b", markdown: true },
      },
      {
        field: "hide",
        before: { text: "All boxes", markdown: false, described: true },
        after: { text: "CDN", markdown: false },
      },
    ]);
    const of = (type: string) => ({ title: "D", type, boxes, arrows: [{ ...to, text: "x" }] });
    expect(change("diagram", of("flow"), of("sequence"))).toEqual([
      {
        field: "type",
        before: { text: "Flow", markdown: false, described: true },
        after: { text: "Exchange", markdown: false, described: true },
      },
    ]);
  });
});

describe("UPD-8: an item of a kind this app doesn't know (KIND-5)", () => {
  it("shows its lists as they are stored", () => {
    const later = (labels: unknown): ItemRow => ({
      ...concept("x", ""),
      kind: "later",
      revision: JSON.stringify(labels),
      content: { labels },
    });
    const changes = describeChanges(
      "f",
      "1",
      "2",
      [later([{ a: 1 }])],
      [later(["b", "c"])],
      new Set(),
    );
    expect(changes.changed[0]?.fields).toEqual([
      {
        field: "labels",
        before: { text: '[{"a":1}]', markdown: false },
        after: { text: "b, c", markdown: false },
      },
    ]);
  });
});

describe("UPD-8: a word's sound", () => {
  const word = (sound?: string): ItemRow => ({
    feedId: "f",
    itemId: "a",
    position: 0,
    revision: `sha256:${sound}`,
    kind: "vocab",
    policy: "memorize",
    content: {
      word: "board game",
      translation: "Brettspiel",
      language: "en",
      translationLanguage: "de",
      ...(sound ? { sound: { src: `media/${sound}`, sha256: sound } } : {}),
    },
    url: null,
  });
  const changed = (from: ItemRow, to: ItemRow) =>
    describeChanges("f", "v1", "v2", [from], [to], new Set(["f/a/understand"])).changed;

  it("is named without its file, and never makes a big change", () => {
    const old = { text: messages.changes.sound.before, markdown: false, described: true };
    const next = { text: messages.changes.sound.after, markdown: false, described: true };
    const cases = [
      [word(), word("1"), null, next],
      [word("1"), word("2"), old, next],
      [word("1"), word(), old, null],
    ] as const;
    for (const [from, to, before, after] of cases) {
      expect(changed(from, to)).toMatchObject([
        { big: false, fields: [{ field: "sound", before, after }] },
      ]);
    }
  });
});

describe("UPD-8: a changed picture", () => {
  const image = (letter: string, alt: string) => ({ src: "x", sha256: letter.repeat(64), alt });
  const item = (kind: string, content: Record<string, unknown>): ItemRow => ({
    ...concept("a", "About it."),
    revision: `sha256:${JSON.stringify(content)}`,
    kind,
    policy: kind === "lesson" ? "study" : "memorize",
    content,
  });
  const fields = (from: ItemRow, to: ItemRow) =>
    describeChanges("f", "v1", "v2", [from], [to], new Set()).changed[0]?.fields;
  const print = (image?: object) =>
    item("concept", { term: "Print", body: "A copy.", ...(image ? { image } : {}) });

  it("is named without its file, since the device has only accepted ones", () => {
    const { before, after } = messages.changes.image;
    const named = (text: string) => ({ text, markdown: false, described: true });
    expect(fields(print(), print(image("a", "A wave.")))).toEqual([
      { field: "image", before: null, after: named(after) },
    ]);
    expect(fields(print(image("a", "A wave.")), print(image("b", "A wave.")))).toEqual([
      { field: "image", before: named(before), after: named(after) },
    ]);
  });

  it("shows its description when only that changed", () => {
    expect(fields(print(image("a", "A wave.")), print(image("a", "A *huge* wave.")))).toEqual([
      {
        field: "image",
        before: { text: "A wave.", markdown: false },
        after: { text: "A *huge* wave.", markdown: false },
      },
    ]);
  });

  it("shows in a lesson's text by its description, and says when it is another one", () => {
    const lesson = (image?: object) =>
      item("lesson", { title: "Prints", steps: [{ type: "text", body: "Look.", image }] });
    const [change] = fields(lesson(image("a", "A wave.")), lesson(image("b", "A wave."))) ?? [];
    expect(change?.before?.text).toBe("*Picture: A wave\\.*\n\nLook.");
    expect(change?.after?.text).toBe("*New picture: A wave\\.*\n\nLook.");
    const [odd] = fields(lesson(), lesson(image("a", " A *big*\n\nwave "))) ?? [];
    expect(odd?.after?.text).toBe("*New picture: A \\*big\\* wave*\n\nLook.");
    const [added] = fields(lesson(), lesson(image("a", "A wave."))) ?? [];
    expect(added?.before?.text).toBe("Look.");
    expect(added?.after?.text).toContain("New picture");
  });
});

describe("UPD-11 to UPD-13: accepting an update", () => {
  function changesWithCard(): SourceChanges {
    return describeChanges(
      "f",
      "v1",
      "v2",
      [concept("a", "The old explanation of alpha"), concept("b", "Beta")],
      [concept("a", rewrite), concept("b", "Beta, longer"), concept("c", "New")],
      new Set(["f/a/recall", "f/b/recall"]),
    );
  }

  function api(accepts: boolean) {
    const calls: unknown[][] = [];
    const accept: AcceptApi = {
      accept: async (...args) => {
        calls.push(args);
        return accepts;
      },
    };
    return { accept, calls };
  }

  it("accepts from the compared copy with its counts, starts over the chosen items, and reads again", async () => {
    await deviceDb().cards.put(scheduler.rate(scheduler.newCard("f/a/recall", now), 3, now));
    const { accept, calls } = api(true);
    const read = vi.fn(async () => 0);
    const save = vi.fn(async () => {});
    const changes = changesWithCard();
    expect(await acceptUpdate(changes, new Set(["a"]), now, accept, deviceDb(), read, save)).toBe(
      true,
    );
    expect(calls).toEqual([["f", "v1", "v2", { added: 1, changed: 2, removed: 0 }, now]]);
    expect(await deviceDb().resetEvents.toArray()).toEqual([
      expect.objectContaining({ skillId: "f/a/recall", revision: changes.changed[0]?.revision }),
    ]);
    expect(await deviceDb().cards.get("f/a/recall")).toBeUndefined();
    expect(read).toHaveBeenCalled();
    // The resets go up at once (SYNC-8).
    expect(save).toHaveBeenCalled();
  });

  it("starts nothing over when another device accepted something else first", async () => {
    const { accept } = api(false);
    const read = vi.fn(async () => 0);
    const save = vi.fn(async () => {});
    expect(
      await acceptUpdate(
        changesWithCard(),
        new Set(["a", "b"]),
        now,
        accept,
        deviceDb(),
        read,
        save,
      ),
    ).toBe(false);
    expect(await deviceDb().resetEvents.count()).toBe(0);
    expect(read).toHaveBeenCalled();
    expect(save).not.toHaveBeenCalled();
  });

  it("starts over only items that offer it", async () => {
    const { accept } = api(true);
    await acceptUpdate(
      changesWithCard(),
      new Set(["c", "b"]),
      now,
      accept,
      deviceDb(),
      async () => 0,
      async () => {},
    );
    expect((await deviceDb().resetEvents.toArray()).map((event) => event.skillId)).toEqual([
      "f/b/recall",
    ]);
    expect(await unsavedReviewCount()).toBe(1);
  });

  it("rejects when the backend can't be reached, and changes nothing", async () => {
    const accept: AcceptApi = {
      accept: async () => {
        throw new Error("offline");
      },
    };
    await expect(
      acceptUpdate(changesWithCard(), new Set(["a"]), now, accept, deviceDb(), async () => 0),
    ).rejects.toThrow("offline");
    expect(await deviceDb().resetEvents.count()).toBe(0);
  });
});

describe("UPD-19, UPD-20: the Today line and Later", () => {
  it("names the sources with updates, and leaves out what Later put off until a newer version", async () => {
    for (const [feedId, title] of [
      ["f1", "First"],
      ["f2", "Second"],
    ] as const) {
      await deviceDb().sources.put({
        feedId,
        url: `https://example.com/${feedId}.json`,
        versionId: "v1",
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
        update: { versionId: "v2", added: 1, changed: 0, removed: 0, big: 0 },
      });
    }
    expect((await readStart(now, "account")).updates).toEqual(["First", "Second"]);
    await putOff();
    expect((await readStart(now, "account")).updates).toEqual([]);
    // The dot on Sources stays: the updates are still there.
    expect((await readStart(now, "account")).sources.every((source) => source.update)).toBe(true);
    await deviceDb().sources.update("f2", {
      update: { versionId: "v3", added: 2, changed: 0, removed: 0, big: 0 },
    });
    expect((await readStart(now, "account")).updates).toEqual(["Second"]);
  });
});
