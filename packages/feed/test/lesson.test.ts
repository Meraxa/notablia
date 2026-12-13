// The lesson kind: its schema, revision and practice steps (FEED-16, FEED-17).
// docs/architecture/feed-format.md, "Lesson"
import { describe, expect, it } from "vitest";
import {
  checkFeed,
  compareVersions,
  isBigChange,
  isLearnable,
  kindOf,
  READER,
  revision,
  type VersionItem,
} from "../src/index.ts";

async function withRevision(item: Record<string, unknown>) {
  item.revision = await revision(item as { kind: string });
  return item;
}

function concept(id: string, policy = "memorize") {
  return withRevision({ id, kind: "concept", policy, term: id, body: `What ${id} means.` });
}

function quote(id: string) {
  return withRevision({
    id,
    kind: "quote",
    policy: "resurface",
    text: "Spacing beats massing.",
    work: { type: "book", title: "Memory" },
  });
}

function lesson(overrides: Record<string, unknown> = {}) {
  return withRevision({
    id: "lessons/rating",
    kind: "lesson",
    policy: "study",
    title: "How a card comes back",
    unit: "Learning with notablia",
    steps: [
      { type: "text", body: "After you turn a card over, you **rate** it." },
      { type: "practice", item: "ratings" },
      { type: "text", body: "FSRS turns your rating into the next review." },
      { type: "practice", item: "fsrs" },
    ],
    ...overrides,
  });
}

async function course(...extra: Array<Record<string, unknown>>) {
  return {
    format: 1,
    source: { title: "How notablia works", language: "en" },
    items: [await lesson(), await concept("ratings"), await concept("fsrs"), ...extra],
  };
}

async function invalid(feed: unknown): Promise<string> {
  const result = await checkFeed(feed);
  if (result.ok || result.problem.kind !== "invalid") throw new Error("expected invalid");
  return result.problem.message;
}

describe("The lesson kind", () => {
  it("is learned with the policy study, through the skill study", () => {
    expect(isLearnable({ kind: "lesson", policy: "study" })).toBe(true);
    expect(isLearnable({ kind: "lesson", policy: "memorize" })).toBe(false);
    expect(isLearnable({ kind: "concept", policy: "study" })).toBe(false);
    expect(kindOf("lesson")?.skills).toEqual(["study"]);
    expect(kindOf("lesson")?.tested).toEqual(["title", "steps"]);
  });

  it("raises the reader, so feeds read before are read again (DATA-5)", () => {
    expect(READER).toBe(4);
  });

  it("learns a lesson with the items it practises, in feed order", async () => {
    const result = await checkFeed(await course());
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.learnable.map((item) => item.id)).toEqual(["lessons/rating", "ratings", "fsrs"]);
    expect(result.skipped).toBe(0);
  });

  it("learns a lesson without a unit, and one that only has text", async () => {
    const plain = await lesson({ unit: undefined, steps: [{ type: "text", body: "Hello." }] });
    delete plain.unit;
    await withRevision(plain);
    const result = await checkFeed({ ...(await course()), items: [plain] });
    expect(result.ok).toBe(true);
  });

  it("stores exactly what its revision covers, without x- fields (KIND-3)", async () => {
    const item = await lesson({
      "x-draft": true,
      steps: [
        { type: "text", body: "Hello.", "x-note": "shorten" },
        { type: "quiz", q: "?" },
      ],
    });
    expect(kindOf("lesson")?.content(item as never)).toEqual({
      title: "How a card comes back",
      unit: "Learning with notablia",
      steps: [
        { type: "text", body: "Hello." },
        { type: "quiz", q: "?" },
      ],
    });
  });
});

describe("FEED-1: the lesson's schema", () => {
  const steps = (steps: unknown[]) =>
    course().then(async (feed) => {
      feed.items[0] = await lesson({ steps });
      return feed;
    });

  it("names a field a lesson is missing or gets wrong", async () => {
    const without = await lesson();
    delete without.steps;
    expect(await invalid({ ...(await course()), items: [without] })).toBe(
      "items[0].steps is missing.",
    );
    expect(
      await invalid(
        await course().then(async (feed) => {
          feed.items[0] = await lesson({ title: "" });
          return feed;
        }),
      ),
    ).toBe("items[0].title is empty.");
    expect(
      await invalid(
        await course().then(async (feed) => {
          feed.items[0] = await lesson({ unit: "u".repeat(101) });
          return feed;
        }),
      ),
    ).toBe("items[0].unit is longer than 100 characters.");
  });

  it("needs 1 to 50 steps", async () => {
    expect(await invalid(await steps([]))).toBe("items[0].steps must NOT have fewer than 1 items.");
    const many = Array.from({ length: 51 }, () => ({ type: "text", body: "…" }));
    expect(await invalid(await steps(many))).toBe("items[0].steps has more than 50 entries.");
  });

  it("checks the fields of a text step and a practice step", async () => {
    expect(await invalid(await steps([{ type: "text" }]))).toBe(
      "items[0].steps[0].body is missing.",
    );
    expect(await invalid(await steps([{ type: "practice" }]))).toBe(
      "items[0].steps[0].item is missing.",
    );
    expect(await invalid(await steps([{ type: "text", body: "Hi.", item: "fsrs" }]))).toBe(
      "items[0].steps[0].item isn't allowed.",
    );
    expect(await invalid(await steps([{ type: "practice", item: "Not an ID" }]))).toMatch(
      /^items\[0\]\.steps\[0\]\.item isn't a valid item ID/,
    );
    expect(await invalid(await steps([{ body: "Hi." }]))).toBe(
      "items[0].steps[0].type is missing.",
    );
  });

  it("accepts x- fields in a step", async () => {
    const feed = await steps([{ type: "text", body: "Hi.", "x-note": "shorten" }]);
    expect((await checkFeed(feed)).ok).toBe(true);
  });
});

describe("FEED-17: step types notablia doesn't know yet", () => {
  it("keeps such a step in the lesson, checking only its type", async () => {
    const feed = await course();
    feed.items[0] = await lesson({
      steps: [
        { type: "text", body: "Pick one." },
        { type: "choice", options: ["a", "b"], answer: 0, explain: { a: "Yes." } },
      ],
    });
    const result = await checkFeed(feed);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const learned = result.learnable[0] as { steps: unknown[] };
    expect(learned.steps).toHaveLength(2);
  });
});

describe("FEED-6: a lesson's revision", () => {
  it("hashes the JSON of kind, title, unit and each step's sorted fields", async () => {
    // The same hash, computed independently with Node's crypto module.
    const { createHash } = await import("node:crypto");
    const json =
      '["lesson","Title","",[[["body","Body"],["type","text"]],[["item","x"],["type","practice"]]]]';
    const expected = createHash("sha256").update(json).digest("hex");
    const item = {
      kind: "lesson",
      title: "Title",
      steps: [
        { type: "text", body: "Body" },
        { type: "practice", item: "x" },
      ],
    };
    expect(await revision(item)).toBe(`sha256:${expected}`);
  });

  it("covers title, unit and every step", async () => {
    const base = await lesson();
    for (const change of [
      { title: "How cards come back" },
      { unit: "Basics" },
      { steps: [{ type: "text", body: "Different." }] },
      { steps: [...(base.steps as unknown[])].reverse() },
    ]) {
      expect((await lesson(change)).revision).not.toBe(base.revision);
    }
  });

  it("is kept by reformatting, key order and x- fields", async () => {
    const base = await lesson();
    const reformatted = await lesson({
      title: "  How a card\n comes back ",
      unit: "Learning  with notablia",
      steps: [
        { body: "After you turn a card over,   you **rate** it.  \n", type: "text" },
        { item: "ratings", type: "practice", "x-hint": "first" },
        { type: "text", body: "FSRS turns your rating into the next review." },
        { type: "practice", item: "fsrs" },
      ],
    });
    expect(reformatted.revision).toBe(base.revision);
  });

  it("treats a missing unit like an empty one", async () => {
    const without = await lesson();
    delete without.unit;
    expect(await revision(without as { kind: string })).toBe((await lesson({ unit: "" })).revision);
  });

  it("fingerprints a step of an unknown type by its fields, whatever their order", async () => {
    const one = await lesson({ steps: [{ type: "choice", options: ["a  b"], answer: 0 }] });
    const two = await lesson({ steps: [{ answer: 0, options: ["a b"], type: "choice" }] });
    const three = await lesson({ steps: [{ type: "choice", options: ["a b"], answer: 1 }] });
    expect(two.revision).toBe(one.revision);
    expect(three.revision).not.toBe(one.revision);
  });
});

describe("FEED-16: practice steps", () => {
  it("refuses a step that names no item of the feed", async () => {
    const feed = await course();
    feed.items.splice(2, 1);
    expect(await invalid(feed)).toBe('items[0].steps[3].item names no item of the feed, "fsrs".');
  });

  it("refuses a step that names a lesson", async () => {
    const other = await lesson({ id: "lessons/other", steps: [{ type: "text", body: "…" }] });
    const feed = await course(other);
    feed.items[0] = await lesson({ steps: [{ type: "practice", item: "lessons/other" }] });
    expect(await invalid(feed)).toBe('items[0].steps[0].item names a lesson, "lessons/other".');
  });

  it("refuses a step that names a reference item", async () => {
    const feed = await course();
    feed.items[2] = await concept("fsrs", "reference");
    expect(await invalid(feed)).toBe(
      'items[0].steps[3].item names "fsrs", whose policy is reference: a lesson practises only items to memorize or resurface.',
    );
  });

  it("refuses an item practised twice, in one lesson or in two", async () => {
    const again = await lesson({
      id: "lessons/again",
      steps: [{ type: "practice", item: "ratings" }],
    });
    expect(await invalid(await course(again))).toBe(
      'items[3].steps[0].item practises "ratings" again, after items[0].steps[1].item.',
    );
  });

  it("accepts a quote, and an item notablia doesn't learn yet, which the app leaves out", async () => {
    const vocab = {
      id: "v",
      kind: "vocab",
      policy: "memorize",
      revision: `sha256:${"0".repeat(64)}`,
    };
    const feed = await course(await quote("q"), vocab);
    feed.items[0] = await lesson({
      steps: [
        { type: "practice", item: "q" },
        { type: "practice", item: "v" },
      ],
    });
    const result = await checkFeed(feed);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.skipped).toBe(1);
  });

  it("doesn't check the steps of a lesson notablia doesn't learn", async () => {
    const feed = await course();
    feed.items[0] = {
      ...(await lesson({ steps: [{ type: "practice", item: "gone" }] })),
      policy: "later",
    };
    const result = await checkFeed(feed);
    expect(result.ok).toBe(true);
  });
});

describe("UPD-9: a changed lesson", () => {
  it("is never a big change: a lesson has no card", async () => {
    const before = (await lesson()) as unknown as VersionItem & Record<string, unknown>;
    const after = (await lesson({
      title: "Something else entirely",
      steps: [{ type: "text", body: "Completely new words here." }],
    })) as unknown as VersionItem & Record<string, unknown>;
    const stored = (item: Record<string, unknown>): VersionItem => ({
      id: item.id as string,
      kind: "lesson",
      policy: "study",
      revision: item.revision as string,
      content: kindOf("lesson")?.content(item as never) ?? {},
    });
    const [change] = compareVersions([stored(before)], [stored(after)]).changed;
    if (!change) throw new Error("expected a change");
    expect(change.fields.map((field) => field.field)).toEqual(["title", "steps"]);
    expect(isBigChange(change, true)).toBe(false);
  });
});
