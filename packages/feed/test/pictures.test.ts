// Pictures of words, concepts and lessons (docs/architecture/media.md, MEDIA-1,
// MEDIA-5; feed-format.md, "Revisions").
import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import * as feed from "../src/index.ts";

const { checkFeed, compareVersions, KINDS, kindOf } = feed;

/** An item with any fields: these tests also use ones no kind has. */
type Item = { kind: string; [field: string]: unknown };
const revision = (item: Item) => feed.revision(item);

const sha256 = "0123456789abcdef".repeat(4);
const picture = { src: "images/wave.webp", sha256 };
const image = { ...picture, alt: "A huge wave over a boat." };
const stored = { src: `media/${sha256}`, sha256 };

const WORD = {
  id: "wave",
  kind: "vocab",
  policy: "memorize",
  word: "wave",
  translation: "Welle",
  language: "en",
  translationLanguage: "de",
};
const CONCEPT = {
  id: "print",
  kind: "concept",
  policy: "memorize",
  term: "Print",
  body: "A copy.",
};
const lesson = (...steps: unknown[]) => ({
  id: "lessons/wave",
  kind: "lesson",
  policy: "study",
  title: "The wave",
  steps,
});

const hash = (content: unknown[]) =>
  `sha256:${createHash("sha256").update(JSON.stringify(content)).digest("hex")}`;
const content = (item: Item) => kindOf(item.kind)?.content(item);
const files = (item: Item) => kindOf(item.kind)?.files?.(item);

/** The check's sentence about a feed with this item, or null when it takes it. */
async function problem(item: Item) {
  const items = [{ ...item, revision: await revision(item).catch(() => hash([])) }];
  const checked = await checkFeed({ format: 1, source: { title: "T", language: "en" }, items });
  if (checked.ok) return null;
  return checked.problem.kind === "invalid" ? checked.problem.message : checked.problem.kind;
}

describe("MEDIA-1: which items have a picture", () => {
  it("takes one with a word, a concept and a text step", async () => {
    expect(await problem({ ...WORD, image: picture })).toBeNull();
    expect(await problem({ ...CONCEPT, image })).toBeNull();
    expect(await problem({ ...CONCEPT, policy: "reference", image })).toBeNull();
    expect(await problem(lesson({ type: "text", body: "Look.", image }))).toBeNull();
  });

  it("needs a description, except for a word, whose translation says the same (VOC-29)", async () => {
    expect(await problem({ ...CONCEPT, image: picture })).toBe("items[0].image.alt is missing.");
    expect(
      await problem(lesson({ type: "text", body: "Look.", image: { ...image, alt: "" } })),
    ).toBe("items[0].steps[0].image.alt is empty.");
    expect(await problem({ ...WORD, image })).toBe("items[0].image.alt isn't allowed.");
    expect(await problem(lesson({ type: "practice", item: "x", image }))).toBe(
      "items[0].steps[0].image isn't allowed.",
    );
  });

  it("names each file with its path, for whoever stores and downloads them", () => {
    const sound = { src: "s.mp3", sha256: "f".repeat(64) };
    expect(files({ ...WORD, sound, image: picture })).toEqual([
      { field: "sound", sha256: sound.sha256 },
      { field: "image", sha256 },
    ]);
    expect(files(WORD)).toEqual([]);
    expect(files({ ...CONCEPT, image })).toEqual([{ field: "image", sha256 }]);
    const steps = [
      { type: "text", body: "One." },
      { type: "text", body: "Two.", image },
    ];
    expect(files(lesson(...steps))).toEqual([{ field: "steps[1].image", sha256 }]);
  });

  it("leaves out no field of a kind that holds a file (KIND-2)", () => {
    for (const kind of KINDS) {
      const media = Object.entries(kind.fields).filter(([, { $ref }]) =>
        ["#/$defs/media", "#/$defs/image"].includes(String($ref)),
      );
      const item = Object.fromEntries(media.map(([field]) => [field, image]));
      if (media.length === 0) continue;
      expect(kind.files?.({ kind: kind.kind, ...item }).map(({ field }) => field)).toEqual(
        media.map(([field]) => field),
      );
    }
  });
});

describe("MEDIA-5: pictures in revisions", () => {
  it("come last, as a list, in the documented form", async () => {
    const word = ["vocab", "wave", "Welle", "en", "de", [], "", "", ""];
    expect(await revision({ ...WORD, image: picture })).toBe(hash([...word, [sha256]]));
    const sound = { src: "s.mp3", sha256: "f".repeat(64) };
    expect(await revision({ ...WORD, sound, image: picture })).toBe(
      hash([...word, sound.sha256, [sha256]]),
    );
    expect(await revision({ ...CONCEPT, image: { ...image, alt: " A  huge wave. " } })).toBe(
      hash(["concept", "Print", "A copy.", [sha256, "A huge wave."]]),
    );
    expect(await revision(lesson({ type: "text", body: "Look.", image }))).toBe(
      hash([
        "lesson",
        "The wave",
        "",
        [
          [
            ["body", "Look."],
            [
              "image",
              [
                ["alt", image.alt],
                ["sha256", sha256],
              ],
            ],
            ["type", "text"],
          ],
        ],
      ]),
    );
  });

  it("stay when a file moves, and change with the file and its description", async () => {
    const step = (picture: object, type = "text") =>
      lesson({ type, body: "Look.", image: picture });
    for (const make of [
      (picture: object) => ({ ...CONCEPT, image: picture }),
      (picture: object) => step(picture),
      // Of a type notablia doesn't know yet (FEED-17).
      (picture: object) => step(picture, "gallery"),
    ]) {
      const before = await revision(make(image));
      expect(await revision(make({ ...image, src: "elsewhere.webp", "x-by": "me" }))).toBe(before);
      expect(await revision(make({ ...image, sha256: "a".repeat(64) }))).not.toBe(before);
      expect(await revision(make({ ...image, alt: "A wave." }))).not.toBe(before);
    }
  });

  it("are stored under their name in notablia, without x- fields (KIND-3)", () => {
    const marked = { ...image, "x-by": "me" };
    expect(content({ ...WORD, image: picture })?.image).toEqual(stored);
    expect(content({ ...CONCEPT, image: marked })?.image).toEqual({
      ...stored,
      alt: image.alt,
    });
    const steps = [
      { type: "text", body: "Look.", image: marked },
      { type: "gallery", images: [marked] },
    ];
    expect(content(lesson(...steps))?.steps).toEqual([
      { type: "text", body: "Look.", image: { ...stored, alt: image.alt } },
      { type: "gallery", images: [{ ...stored, alt: image.alt }] },
    ]);
  });

  it("shows a new picture as a change of its own field (UPD-8)", async () => {
    const version = async (item: Item & { id: string; policy: string }) => ({
      ...item,
      revision: await revision(item),
      content: content(item) ?? {},
    });
    const { changed } = compareVersions(
      [await version(CONCEPT)],
      [await version({ ...CONCEPT, image })],
    );
    expect(changed[0]?.fields.map(({ field }) => field)).toEqual(["image"]);
  });
});
