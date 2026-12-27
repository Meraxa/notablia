import { describe, expect, it } from "vitest";
import {
  checkFeed,
  exportFeed,
  exportFileName,
  type FeedCheck,
  fillRevisions,
  KINDS,
  kindOf,
  type StoredVersion,
} from "../src/index.ts";

/** A course an agent wrote without revisions: one item of each kind, and a lesson. */
function agentFile(): {
  format: number;
  source: Record<string, unknown>;
  items: Record<string, unknown>[];
} {
  return {
    format: 1,
    source: {
      title: "Hokusai",
      author: "Claude",
      language: "en",
      description: "The life and work of Katsushika Hokusai.",
      credits: [
        {
          title: "Hokusai",
          author: "Wikipedia contributors",
          url: "https://en.wikipedia.org/wiki/Hokusai",
          license: "CC-BY-SA-4.0",
        },
      ],
    },
    items: [
      {
        id: "lessons/born-in-edo",
        kind: "lesson",
        policy: "study",
        title: "Born in Edo",
        unit: "Life",
        steps: [
          { type: "text", body: "Hokusai was born in **Edo** in 1760.", "x-draft": true },
          { type: "practice", item: "edo" },
          { type: "practice", item: "everywhere" },
        ],
        url: "https://en.wikipedia.org/wiki/Hokusai",
      },
      {
        id: "edo",
        kind: "concept",
        policy: "memorize",
        term: "Edo",
        body: "The old name of **Tokyo**.",
        url: "https://en.wikipedia.org/wiki/Edo",
        "x-note": "checked",
      },
      {
        id: "everywhere",
        kind: "quote",
        policy: "resurface",
        text: "Everywhere means nowhere.",
        work: { type: "book", title: "Moral Letters to Lucilius", author: "Seneca" },
        note: "Letter 2.",
      },
      {
        id: "prints",
        kind: "concept",
        policy: "reference",
        term: "Print formats",
        body: "| Format | Size |\n| --- | --- |\n| ōban | 39 × 26 cm |",
      },
      {
        id: "woodblock",
        kind: "vocab",
        policy: "memorize",
        word: "woodblock",
        translation: "Druckstock",
        language: "en",
        translationLanguage: "de",
        accept: ["wood block"],
        example: "The **woodblock** wears out.",
      },
      {
        id: "resize",
        kind: "command",
        policy: "memorize",
        task: "Make a picture 800 pixels wide",
        command: "ffmpeg -i <picture> -vf scale=800:-1 out.webp",
        accept: ["magick <picture> -resize 800 out.webp"],
        note: "The height follows.",
      },
      {
        id: "steps-of-a-print",
        kind: "list",
        policy: "memorize",
        title: "How a print is made",
        ordered: true,
        entries: [
          { text: "Drawing", detail: "The artist's design" },
          { text: "Carving", detail: "One block for each color", "x-days": 5 },
          { text: "Printing" },
        ],
      },
      {
        id: "print-or-painting",
        kind: "comparison",
        policy: "reference",
        title: "Print or painting?",
        sides: ["Print", "Painting"],
        statements: [
          { text: "There are many of it", side: "Print" },
          { text: "Needs a carved block", side: "Print" },
          { text: "There is only one", side: "Painting" },
          { text: "Is made with a brush alone", side: "Painting" },
        ],
      },
      {
        id: "how-a-print-is-made",
        kind: "diagram",
        policy: "memorize",
        title: "Who does what for a print?",
        type: "sequence",
        boxes: ["Artist", "Carver", "Printer"],
        arrows: [
          { from: "Artist", to: "Carver", text: "the drawing" },
          { from: "Carver", to: "Printer", text: "the blocks", "x-days": 5 },
          { from: "Printer", to: "Artist", text: "a proof" },
        ],
        hide: ["the drawing", "the blocks", "a proof"],
        note: "The publisher pays them all.",
      },
    ],
  };
}

function accepted(result: FeedCheck) {
  if (!result.ok)
    throw new Error(`expected the feed to pass, got ${JSON.stringify(result.problem)}`);
  return result;
}

async function invalid(json: unknown): Promise<string> {
  const result = await checkFeed(json);
  if (result.ok || result.problem.kind !== "invalid") throw new Error("expected invalid");
  return result.problem.message;
}

/** What the backend stores of a checked feed (DATA-5, KIND-3), as the Data API gives it back. */
function stored(result: Extract<FeedCheck, { ok: true }>): StoredVersion {
  const { source } = result.feed;
  return {
    format: result.feed.format,
    source: {
      title: source.title,
      author: source.author ?? null,
      homepage: source.homepage ?? null,
      language: source.language,
      description: source.description ?? null,
      license: source.license ?? null,
      credits: source.credits ?? null,
    },
    items: result.learnable.map((item) => ({
      id: item.id,
      kind: item.kind,
      policy: item.policy,
      url: item.url ?? null,
      revision: item.revision,
      content: kindOf(item.kind)?.content(item) ?? {},
    })),
  };
}

describe("HOST-3: revisions a file leaves out", () => {
  it("fills in the revision of every item notablia learns, so the file passes", async () => {
    const file = agentFile();
    expect(await fillRevisions(file)).toBe(file.items.length);
    const result = accepted(await checkFeed(file));
    expect(result.learnable.map((item) => item.id)).toEqual(file.items.map((item) => item.id));
  });

  it("keeps a revision the file gives, so a wrong one refuses the file", async () => {
    const file = agentFile();
    const wrong = `sha256:${"0".repeat(64)}`;
    file.items[1] = { ...file.items[1], revision: wrong };
    expect(await fillRevisions(file)).toBe(file.items.length - 1);
    expect(file.items[1]?.revision).toBe(wrong);
    expect(await invalid(file)).toBe("items[1].revision doesn't match the item's content.");
  });

  it("gives no revision to an item notablia can't learn yet, which needs its own", async () => {
    const file = agentFile();
    file.items.push({ id: "fuji", kind: "image", policy: "memorize", src: "fuji.webp" });
    await fillRevisions(file);
    const last = file.items.length - 1;
    expect(file.items[last]).not.toHaveProperty("revision");
    expect(await invalid(file)).toBe(`items[${last}].revision is missing.`);
  });

  it("leaves an item it can't hash for the check, which names the missing field", async () => {
    const file = agentFile();
    delete file.items[1]?.term;
    await fillRevisions(file);
    expect(await invalid(file)).toBe("items[1].term is missing.");
  });

  it("replaces a wrong revision only when asked, as the revisions tool does", async () => {
    const file = agentFile();
    await fillRevisions(file);
    const right = file.items[1]?.revision;
    file.items[1] = { ...file.items[1], revision: `sha256:${"0".repeat(64)}` };
    expect(await fillRevisions(file, { replace: true })).toBe(1);
    expect(file.items[1]?.revision).toBe(right);
  });

  it("leaves what isn't a feed for the check to refuse", async () => {
    for (const json of [null, "text", [], { format: 1 }, { format: 1, items: "none" }]) {
      expect(await fillRevisions(json)).toBe(0);
    }
  });
});

describe("HOST-11: the exported file", () => {
  it("passes the checks as it is, with the content hash of its version, for every kind", async () => {
    const file = agentFile();
    await fillRevisions(file);
    const version = accepted(await checkFeed(file));
    const exported = accepted(await checkFeed(exportFeed(stored(version))));
    expect(exported.contentHash).toBe(version.contentHash);
    expect(new Set(exported.learnable.map((item) => item.kind))).toEqual(
      new Set(KINDS.map((kind) => kind.kind)),
    );
  });

  it("holds each item's ID, kind, policy, content, URL and revision, without x- fields", async () => {
    const file = agentFile();
    await fillRevisions(file);
    const exported = exportFeed(stored(accepted(await checkFeed(file))));
    expect(exported.source).toEqual(file.source);
    expect(exported.items[1]).toEqual({
      id: "edo",
      kind: "concept",
      policy: "memorize",
      term: "Edo",
      body: "The old name of **Tokyo**.",
      url: "https://en.wikipedia.org/wiki/Edo",
      revision: file.items[1]?.revision,
    });
    expect(exported.items[0]).toMatchObject({
      steps: [
        { type: "text", body: "Hokusai was born in **Edo** in 1760." },
        { type: "practice", item: "edo" },
        { type: "practice", item: "everywhere" },
      ],
    });
    expect(exported.items[3]).not.toHaveProperty("url");
  });

  it("leaves out the source fields the version doesn't have", async () => {
    const file = agentFile();
    file.source = { title: "Hokusai", language: "en" };
    await fillRevisions(file);
    const exported = exportFeed(stored(accepted(await checkFeed(file))));
    expect(exported.source).toEqual({ title: "Hokusai", language: "en" });
  });

  it("differs from its version only by items notablia can't learn yet, which aren't stored", async () => {
    const file = agentFile();
    await fillRevisions(file);
    file.items.push({
      id: "fuji",
      kind: "image",
      policy: "memorize",
      revision: `sha256:${"1".repeat(64)}`,
    });
    const version = accepted(await checkFeed(file));
    const exported = accepted(await checkFeed(exportFeed(stored(version))));
    expect(exported.feed.items.map((item) => item.id)).not.toContain("fuji");
    expect(exported.contentHash).not.toBe(version.contentHash);
  });

  it("is named after the source's title", () => {
    expect(exportFileName("Hokusai")).toBe("hokusai.json");
    expect(exportFileName("How notablia works")).toBe("how-notablia-works.json");
    expect(exportFileName("Notes: git & GitHub!")).toBe("notes-git-github.json");
    expect(exportFileName("Ōsaka 2026")).toBe("saka-2026.json");
    expect(exportFileName("日本の美術")).toBe("learn.json");
    expect(exportFileName("---")).toBe("learn.json");
  });
});
