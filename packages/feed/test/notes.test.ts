// Commands, lists and comparisons, and a concept's other names.
// docs/architecture/feed-format.md, "Command", "List" and "Comparison"
import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import {
  type ChangedItem,
  checkFeed,
  compareVersions,
  fillRevisions,
  isBigChange,
  kindOf,
  READER,
  revision,
  testedWords,
  type VersionItem,
} from "../src/index.ts";

const COMMAND = {
  id: "git/undo",
  kind: "command" as const,
  policy: "memorize",
  task: "Undo the last commit",
  command: "git reset --soft HEAD~1",
};
const LIST = {
  id: "acid",
  kind: "list" as const,
  policy: "memorize",
  title: "ACID",
  entries: [
    { text: "Atomicity", detail: "All or nothing" },
    { text: "Consistency", detail: "No rule is ever broken" },
    { text: "Isolation" },
  ],
};
const COMPARISON = {
  id: "entity",
  kind: "comparison" as const,
  policy: "memorize",
  title: "Entity or value object?",
  sides: ["Entity", "Value object"],
  statements: [
    { text: "Has an identity", side: "Entity" },
    { text: "Can't be changed", side: "Value object" },
    { text: "An order", side: "Entity" },
    { text: "A date range", side: "Value object" },
  ],
};
const CONCEPT = {
  id: "xss",
  kind: "concept" as const,
  policy: "memorize",
  term: "Cross-site scripting",
  body: "A script on a page that others trust.",
};

/** Checks items as an agent or a file brings them: without revisions (HOST-3). */
async function check(...items: Record<string, unknown>[]) {
  const feed = {
    format: 1,
    source: { title: "Notes", language: "en" },
    items: items.map((item) => ({ ...item })),
  };
  await fillRevisions(feed);
  return checkFeed(feed);
}

/** The check's sentence for an item with these fields. */
async function message(item: Record<string, unknown>, overrides: Record<string, unknown>) {
  const result = await check({ ...item, ...overrides });
  if (result.ok || result.problem.kind !== "invalid") throw new Error("expected invalid");
  return result.problem.message;
}

const hash = (content: unknown) =>
  `sha256:${createHash("sha256").update(JSON.stringify(content)).digest("hex")}`;

describe("Commands, lists and comparisons in a feed", () => {
  it("are learned, or only looked up", async () => {
    const reference = [COMMAND, LIST, COMPARISON].map((item) => ({
      ...item,
      id: `${item.id}/look-up`,
      policy: "reference",
    }));
    const result = await check(
      COMMAND,
      { ...LIST, ordered: true, note: "Of a transaction." },
      COMPARISON,
      { ...CONCEPT, accept: ["XSS"] },
      ...reference,
    );
    expect(result.ok && result.learnable.length).toBe(7);
  });

  it("raise the reader, so feeds read before are read again (DATA-5)", () => {
    expect(READER).toBe(7);
  });

  it("name the field that is missing or wrong", async () => {
    expect(await message(COMMAND, { command: "ls\nrm" })).toBe(
      "items[0].command must be a command on one line.",
    );
    expect(await message(COMMAND, { command: "  " })).toBe(
      "items[0].command must be a command on one line.",
    );
    expect(await message(LIST, { entries: LIST.entries.slice(1) })).toBe(
      "items[0].entries has fewer than 3 entries.",
    );
    expect(await message(LIST, { ordered: "yes" })).toBe(
      "items[0].ordered should be true or false.",
    );
    expect(await message(COMPARISON, { sides: ["One", "Two", "Three", "Four"] })).toBe(
      "items[0].sides has more than 3 entries.",
    );
  });

  it("name a broken entry, not the revision it can't have (HOST-2)", async () => {
    const cases: [Record<string, unknown>, Record<string, unknown>, string][] = [
      [LIST, { entries: ["A", "B", "C"] }, "items[0].entries[0] should be an object."],
      [
        COMPARISON,
        { statements: [{ text: "Alone" }, ...COMPARISON.statements] },
        "items[0].statements[0].side is missing.",
      ],
      [COMPARISON, { sides: "Entity" }, "items[0].sides should be a list."],
      [COMMAND, { accept: "ls" }, "items[0].accept should be a list."],
      [CONCEPT, { accept: "XSS" }, "items[0].accept should be a list."],
    ];
    for (const [item, overrides, sentence] of cases) {
      expect(await message(item, overrides)).toBe(sentence);
    }
  });

  it("have statements only for their sides, at least two for each (FEED-18)", async () => {
    const [first, second, third, fourth] = COMPARISON.statements;
    expect(
      await message(COMPARISON, {
        statements: [first, second, third, { ...fourth, side: "Value" }],
      }),
    ).toBe('items[0].statements[3].side names no side, "Value".');
    expect(
      await message(COMPARISON, {
        statements: [first, second, third, { ...fourth, side: "Entity" }],
      }),
    ).toBe('items[0].statements needs at least two for the side "Value object".');
  });

  it("have no text twice, whatever its spaces (FEED-18)", async () => {
    const [first, second, third] = LIST.entries;
    expect(await message(LIST, { entries: [first, second, { text: " Atomicity " }] })).toBe(
      'items[0].entries[2].text repeats entries[0].text, "Atomicity".',
    );
    expect(
      await message(LIST, { entries: [first, second, { ...third, detail: "All  or nothing" }] }),
    ).toBe('items[0].entries[2].detail repeats entries[0].detail, "All or nothing".');
    expect(await message(COMPARISON, { sides: ["Entity", "Entity"] })).toBe(
      'items[0].sides[1] repeats sides[0], "Entity".',
    );
    const again = { text: "An order", side: "Value object" };
    expect(await message(COMPARISON, { statements: [...COMPARISON.statements, again] })).toBe(
      'items[0].statements[4].text repeats statements[2].text, "An order".',
    );
  });
});

describe("Their revisions (FEED-6)", () => {
  it("cover the kind and its fields in the documented order", async () => {
    expect(await revision(COMMAND)).toBe(
      hash(["command", "Undo the last commit", "git reset --soft HEAD~1", [], ""]),
    );
    expect(await revision(LIST)).toBe(
      hash([
        "list",
        "ACID",
        false,
        [
          ["Atomicity", "All or nothing"],
          ["Consistency", "No rule is ever broken"],
          ["Isolation", ""],
        ],
        "",
      ]),
    );
    expect(await revision(COMPARISON)).toBe(
      hash([
        "comparison",
        "Entity or value object?",
        ["Entity", "Value object"],
        COMPARISON.statements.map(({ text, side }) => [text, side]),
        "",
      ]),
    );
    const named = { ...CONCEPT, accept: ["XSS  attack"] };
    const covered = ["concept", CONCEPT.term, CONCEPT.body, { accept: ["XSS attack"] }];
    expect(await revision(named)).toBe(hash(covered));
    const image = { src: "a.webp", sha256: "a".repeat(64), alt: "A script" };
    expect(await revision({ ...named, image } as { kind: string })).toBe(
      hash([...covered, [image.sha256, image.alt]]),
    );
  });

  it("stay for concepts without other names, and what is stored has the same one (KIND-3)", async () => {
    expect(await revision({ ...CONCEPT, accept: [] })).toBe(await revision(CONCEPT));
    for (const item of [
      { ...CONCEPT, accept: ["XSS"], "x-level": 1 },
      { ...COMMAND, accept: [], note: "Careful." },
      { ...LIST, ordered: false, entries: LIST.entries.map((e) => ({ ...e, "x-rank": 1 })) },
      { ...COMPARISON, note: "Both are objects." },
    ]) {
      const stored = kindOf(item.kind)?.content(item) ?? {};
      expect(JSON.stringify(stored)).not.toContain("x-");
      expect(await revision({ kind: item.kind, ...stored })).toBe(await revision(item));
    }
  });

  it("keep the spaces and capitals inside a command, which a shell can tell apart", async () => {
    const same = await revision({ ...COMMAND, command: ` ${COMMAND.command} ` });
    expect(same).toBe(await revision(COMMAND));
    for (const command of ["git reset  --soft HEAD~1", "git reset --soft head~1"]) {
      expect(await revision({ ...COMMAND, command })).not.toBe(await revision(COMMAND));
    }
  });
});

describe("Big changes (UPD-9)", () => {
  const version = (item: { id: string; kind: string }): VersionItem => ({
    id: item.id,
    kind: item.kind,
    policy: "memorize",
    revision: JSON.stringify(item),
    content: kindOf(item.kind)?.content(item) ?? {},
  });
  const change = (before: { id: string; kind: string }, after: { id: string; kind: string }) =>
    compareVersions([version(before)], [version(after)]).changed[0] as ChangedItem;

  it("count the words of a list's entries and a comparison's statements", () => {
    expect(testedWords(version(LIST)).slice(0, 5)).toEqual([
      "acid",
      "all",
      "or",
      "nothing",
      "atomicity",
    ]);
    expect(testedWords(version(COMPARISON))).toContain("identity");
    const reworded = LIST.entries.map((entry, at) => (at === 0 ? { text: "Atomic" } : entry));
    expect(isBigChange(change(LIST, { ...LIST, entries: reworded } as never), true)).toBe(false);
    const other = ["Basically available", "Soft state", "Eventual"].map((text) => ({ text }));
    expect(isBigChange(change(LIST, { ...LIST, entries: other } as never), true)).toBe(true);
  });

  it("don't depend on the order the database keeps an entry's fields in", () => {
    // As jsonb returns them: the shorter key first, whatever the feed had.
    const reversed = LIST.entries.map(({ text, detail }) => (detail ? { detail, text } : { text }));
    const stored = version(LIST);
    expect(testedWords({ ...stored, content: { ...stored.content, entries: reversed } })).toEqual(
      testedWords(stored),
    );
  });
});
