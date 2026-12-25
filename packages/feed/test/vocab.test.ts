import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import {
  type ChangedItem,
  checkFeed,
  compareVersions,
  isBigChange,
  kindOf,
  READER,
  revision,
  type VersionItem,
} from "../src/index.ts";

const WORD = {
  id: "kitchen/colour",
  kind: "vocab" as const,
  policy: "memorize",
  word: "colour",
  translation: "Farbe",
  language: "en",
  translationLanguage: "de",
};
const FULL = {
  ...WORD,
  accept: ["color"],
  example: "Which **colour** do you like?",
  exampleTranslation: "Welche **Farbe** magst du?",
  note: "British spelling",
};

async function feed(...items: Record<string, unknown>[]) {
  return {
    format: 1,
    source: { title: "English vocabulary", language: "en" },
    items: await Promise.all(
      items.map(async (item) => ({ ...item, revision: await revision(item as { kind: string }) })),
    ),
  };
}

/** The check's sentence for a word with these fields; the schema runs before any revision. */
async function message(overrides: Record<string, unknown>) {
  const item = { ...FULL, revision: `sha256:${"0".repeat(64)}`, ...overrides };
  const result = await checkFeed({
    format: 1,
    source: { title: "English vocabulary", language: "en" },
    items: [item],
  });
  if (result.ok || result.problem.kind !== "invalid") throw new Error("expected invalid");
  return result.problem.message;
}

describe("Words in a feed", () => {
  it("learns a word with only what it needs, and one with everything", async () => {
    const result = await checkFeed(await feed(WORD, { ...FULL, id: "full", "x-level": "A1" }));
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.learnable.map((item) => item.id)).toEqual(["kitchen/colour", "full"]);
    expect(result.skipped).toBe(0);
  });

  it("raises the reader, so feeds read before are read again (DATA-5)", () => {
    expect(READER).toBe(5);
  });

  it("names the field a word is missing or gets wrong", async () => {
    for (const field of ["word", "translation", "language", "translationLanguage"]) {
      expect(await message({ [field]: undefined })).toBe(`items[0].${field} is missing.`);
    }
    expect(await message({ word: "" })).toBe("items[0].word is empty.");
    expect(await message({ translation: "a".repeat(201) })).toBe(
      "items[0].translation is longer than 200 characters.",
    );
    expect(await message({ translationLanguage: "German" })).toBe(
      "items[0].translationLanguage isn't a language tag such as en or de.",
    );
    expect(await message({ accept: "color" })).toBe("items[0].accept should be a list.");
    expect(await message({ accept: ["color", ""] })).toBe("items[0].accept[1] is empty.");
    expect(await message({ accept: Array(11).fill("color") })).toBe(
      "items[0].accept has more than 10 entries.",
    );
  });

  it("can be practised by a lesson (FEED-16)", async () => {
    const lesson = {
      id: "lessons/colours",
      kind: "lesson",
      policy: "study",
      title: "Colours",
      steps: [{ type: "practice", item: WORD.id }],
    };
    expect((await checkFeed(await feed(lesson, WORD))).ok).toBe(true);
  });
});

describe("FEED-6: a word's revision", () => {
  const hash = (content: unknown[]) =>
    `sha256:${createHash("sha256").update(JSON.stringify(content)).digest("hex")}`;

  it("covers the kind and its fields in the documented order", async () => {
    expect(await revision(FULL)).toBe(
      hash([
        "vocab",
        "colour",
        "Farbe",
        "en",
        "de",
        ["color"],
        "Which **colour** do you like?",
        "Welche **Farbe** magst du?",
        "British spelling",
      ]),
    );
    expect(await revision(WORD)).toBe(
      hash(["vocab", "colour", "Farbe", "en", "de", [], "", "", ""]),
    );
  });

  it("stays when a word is only reformatted, moved or linked", async () => {
    const same = {
      ...FULL,
      id: "home/colour",
      word: "  colour ",
      accept: ["color "],
      example: "Which  **colour** do you like?  \n",
      url: "https://example.com/colour",
      "x-level": "A1",
    };
    expect(await revision(same)).toBe(await revision(FULL));
  });

  it("changes with every field", async () => {
    const changes = [
      { word: "color" },
      { translation: "Farben" },
      { language: "en-GB" },
      { translationLanguage: "de-CH" },
      { accept: ["color", "colr"] },
      { example: "A new colour." },
      { exampleTranslation: "Eine neue Farbe." },
      { note: "American: color" },
    ];
    const revisions = await Promise.all(changes.map((c) => revision({ ...FULL, ...c })));
    expect(new Set([await revision(FULL), ...revisions]).size).toBe(changes.length + 1);
  });
});

describe("a word's sound", () => {
  const sha256 = "0123456789abcdef".repeat(4);
  const sound = { src: "sounds/home/colour.mp3", sha256 };

  it("is a media object with an https address or a relative path (MEDIA-1, MEDIA-2)", async () => {
    for (const src of [
      sound.src,
      "../colour.mp3",
      "/media/colour.mp3",
      "https://a.example/c.mp3",
    ]) {
      expect((await checkFeed(await feed({ ...WORD, sound: { src, sha256 } }))).ok, src).toBe(true);
    }
    for (const src of ["http://a.example/c.mp3", "data:audio/mpeg;base64,AA", "file:///c.mp3"]) {
      expect(await message({ sound: { src, sha256 } }), src).toBe(
        "items[0].sound.src must be an address that starts with https://, or a relative path without spaces.",
      );
    }
    expect(await message({ sound: "colour.mp3" })).toBe("items[0].sound should be an object.");
    expect(await message({ sound: { src: sound.src } })).toBe("items[0].sound.sha256 is missing.");
    expect(await message({ sound: { ...sound, sha256: sha256.toUpperCase() } })).toBe(
      "items[0].sound.sha256 isn't a SHA-256: 64 lowercase hex digits.",
    );
    expect(await message({ sound: { ...sound, type: "audio/mpeg" } })).toBe(
      "items[0].sound.type isn't allowed.",
    );
  });

  it("changes the revision with its file, not with where the file is (MEDIA-5)", async () => {
    const spoken = await revision({ ...FULL, sound });
    expect(spoken).not.toBe(await revision(FULL));
    expect(await revision({ ...FULL, sound: { ...sound, src: "elsewhere.mp3" } })).toBe(spoken);
    expect(await revision({ ...FULL, sound: { ...sound, sha256: "f".repeat(64) } })).not.toBe(
      spoken,
    );
  });

  it("is stored under its name in notablia, so feeds can share the revision", () => {
    const stored = kindOf("vocab")?.content({ ...WORD, sound } as { kind: string });
    expect(stored?.sound).toEqual({ src: `media/${sha256}`, sha256 });
  });

  it("never makes a change a big one (UPD-9)", () => {
    const item = (rev: string, extra: object): VersionItem => ({
      id: "a",
      kind: "vocab",
      policy: "memorize",
      revision: rev,
      content: { word: "colour", translation: "Farbe", ...extra },
    });
    const [changed] = compareVersions([item("1", {})], [item("2", { sound })]).changed;
    expect(changed?.fields.map(({ field }) => field)).toEqual(["sound"]);
    expect(changed && isBigChange(changed, true)).toBe(false);
  });
});

describe("KIND-3: what is stored of a word", () => {
  const content = (item: Record<string, unknown>) =>
    kindOf("vocab")?.content(item as { kind: string });

  it("is exactly what its revision covers", () => {
    const { id: _id, kind: _kind, policy: _policy, ...fields } = FULL;
    expect(content({ ...FULL, url: "https://example.com", "x-level": "A1" })).toEqual(fields);
  });

  it("is the same without other spellings and with an empty list of them", async () => {
    expect(content({ ...WORD, accept: [] })).toEqual(content(WORD));
    expect(await revision({ ...WORD, accept: [] })).toBe(await revision(WORD));
  });
});

describe("UPD-9: big changes of a word", () => {
  function change(before: Record<string, string>, after: Record<string, string>): ChangedItem {
    const item = (content: Record<string, string>, rev: string): VersionItem => ({
      id: "a",
      kind: "vocab",
      policy: "memorize",
      revision: rev,
      content: { language: "en", translationLanguage: "de", ...content },
    });
    const [changed] = compareVersions([item(before, "1")], [item(after, "2")]).changed;
    if (!changed) throw new Error("expected a change");
    return changed;
  }

  it("keeps the progress when one side is corrected", () => {
    const corrected = change(
      { word: "colour", translation: "Farben" },
      { word: "colour", translation: "Farbe" },
    );
    expect(isBigChange(corrected, true)).toBe(false);
  });

  it("starts over when both sides became another word, but not for a new example", () => {
    const replaced = change(
      { word: "bank", translation: "Ufer" },
      { word: "shore", translation: "Strand" },
    );
    expect(isBigChange(replaced, true)).toBe(true);
    const example = change(
      { word: "bank", translation: "Ufer" },
      { word: "bank", translation: "Ufer", example: "We sat on the bank." },
    );
    expect(isBigChange(example, true)).toBe(false);
  });
});
