// The tool that builds a vocabulary list (docs/architecture/vocabulary.md, "The
// vocabulary repository"), run as a user runs it: copied into a repository.
import { spawnSync } from "node:child_process";
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it } from "vitest";
import { checkFeed, fillRevisions, kindOf } from "../src/index.ts";

const TOOL = fileURLToPath(
  new URL("../../../.agents/skills/notablia-feed/scripts/vocabulary.mjs", import.meta.url),
);
const SOURCE = {
  title: "English vocabulary",
  description: "Words I look up.",
  language: "en",
  translationLanguage: "de",
};

const folders: string[] = [];
afterEach(() => {
  for (const folder of folders.splice(0)) rmSync(folder, { recursive: true });
});

type Tables = Record<string, string | Buffer>;

/** A vocabulary repository with these tables. */
function repository(tables: Tables, source: unknown = SOURCE) {
  const root = mkdtempSync(path.join(tmpdir(), "vocabulary-"));
  folders.push(root);
  mkdirSync(path.join(root, "words"));
  copyFileSync(TOOL, path.join(root, "vocabulary.mjs"));
  if (source !== null) {
    const text = typeof source === "string" ? source : JSON.stringify(source);
    writeFileSync(path.join(root, "source.json"), text);
  }
  for (const [name, text] of Object.entries(tables)) {
    writeFileSync(path.join(root, "words", name), text);
  }
  const file = path.join(root, "learn.json");
  return {
    table: (name: string) => readFileSync(path.join(root, "words", name), "utf8"),
    write: (name: string, text: string) => writeFileSync(path.join(root, "words", name), text),
    built: () => existsSync(file),
    feed: () => JSON.parse(readFileSync(file, "utf8")),
    /** Runs the tool from another folder, since it works on its own. */
    run() {
      const { status, stdout, stderr } = spawnSync(
        process.execPath,
        [path.join(root, "vocabulary.mjs")],
        { cwd: tmpdir(), encoding: "utf8" },
      );
      return { status, stdout, stderr };
    },
  };
}

/** The feed of these tables, once notablia's own check has taken it. */
async function build(tables: Tables, source?: unknown) {
  const repo = repository(tables, source);
  const run = repo.run();
  expect(run.stderr).toBe("");
  expect(run.status).toBe(0);
  const feed = repo.feed();
  const checked = structuredClone(feed);
  await fillRevisions(checked);
  expect(await checkFeed(checked)).toMatchObject({ ok: true, skipped: 0 });
  return { ...repo, items: feed.items, feed, stdout: run.stdout };
}

/** What the tool says about tables it stops at; it must not have written anything. */
function refused(tables: Tables, source?: unknown): string {
  const repo = repository(tables, source);
  const { status, stderr } = repo.run();
  expect(status).toBe(1);
  expect(repo.built()).toBe(false);
  for (const [name, text] of Object.entries(tables)) {
    if (typeof text === "string") expect(repo.table(name)).toBe(text);
  }
  expect(stderr).toContain("Nothing was written.");
  return stderr;
}

const words = (items: { word: string }[]) => items.map((item) => item.word);
const row = (cells: string) => `id,word,translation\n${cells}\n`;

describe("VOC-13: the tables", () => {
  it("reads commas and semicolons, quoted cells, and line ends of any system", async () => {
    const { items } = await build({
      "a.csv": 'id,word,translation,note\na/hi,"hi, there",hallo,"He said ""hi"".\nTwice."\n',
      "b.csv":
        "\uFEFFid;word;translation;example\r\nb/well;well, well;na so was;Well, well!\r\n" +
        'b/semi;"a; b";"c; d";\r\n',
    });
    expect(items).toMatchObject([
      { word: "hi, there", translation: "hallo", note: 'He said "hi".\nTwice.' },
      { word: "well, well", translation: "na so was", example: "Well, well!" },
      { word: "a; b", translation: "c; d" },
    ]);
  });

  it("reads a quoted cell after a space, and a quotation mark inside an unquoted one", async () => {
    const { items } = await build({ "a.csv": row('a/x, "one, two" ,eins\na/y,5" nail,Nagel') });
    expect(words(items)).toEqual(["one, two", '5" nail']);
  });

  it("finds columns by name, ignores x- columns, empty rows and empty columns", async () => {
    const { items } = await build({
      "a.csv":
        "translation,x-level,word,id,\nFarbe,A1,colour,a/colour,\n,,,,\n\nKoch,B1,chef,a/chef",
    });
    expect(items).toMatchObject([
      { id: "a/colour", word: "colour", translation: "Farbe" },
      { id: "a/chef", word: "chef", translation: "Koch" },
    ]);
    expect(Object.keys(items[0])).not.toContain("x-level");
  });

  it.each([
    [
      "an unknown column",
      "id,word,translation,Example\n,a,b,c\n",
      'the column "Example" is unknown',
    ],
    ["a missing column", "word,translation\na,b\n", 'the column "id" is missing'],
    ["a column twice", "id,word,word,translation\n,a,b,c\n", 'the column "word" is there twice'],
    ["an empty table", "", 'the column "id" is missing'],
    ["a separator in a cell", row(",one,eins, zwei"), "row 2: there are more cells than columns"],
    ["an open quotation mark", row(',"one,eins'), "row 2: a quotation mark is never closed"],
    ["text after a quoted cell", row(',"one" two,eins'), "row 2: there is text after a closing"],
  ])("stops at %s", (_, table, message) => {
    expect(refused({ "a.csv": table })).toContain(`words/a.csv`);
    expect(refused({ "a.csv": table })).toContain(message);
  });

  it("stops at a table that isn't UTF-8", () => {
    const table = Buffer.from(row(",thorough,gründlich"), "latin1");
    expect(refused({ "a.csv": table })).toContain("words/a.csv: this isn't a UTF-8 file.");
  });
});

describe("VOC-14: the feed", () => {
  it("holds a word for each row, the tables by file name, with the languages of source.json", async () => {
    const { feed } = await build({
      "work.csv": row("w/b,b,B\nw/a,a,A"),
      "kitchen.csv":
        "id,word,translation,accept,example,exampleTranslation,note\n" +
        "k/colour,colour,Farbe,color | kolor |,Which **colour**?,Welche **Farbe**?,British\n" +
        "k/pan,pan,Pfanne,,,,\n",
    });
    const vocab = { kind: "vocab", policy: "memorize", language: "en", translationLanguage: "de" };
    expect(feed).toEqual({
      format: 1,
      source: { title: SOURCE.title, description: SOURCE.description, language: "en" },
      items: [
        {
          ...vocab,
          id: "k/colour",
          word: "colour",
          translation: "Farbe",
          accept: ["color", "kolor"],
          example: "Which **colour**?",
          exampleTranslation: "Welche **Farbe**?",
          note: "British",
        },
        { ...vocab, id: "k/pan", word: "pan", translation: "Pfanne" },
        { ...vocab, id: "w/b", word: "b", translation: "B" },
        { ...vocab, id: "w/a", word: "a", translation: "A" },
      ],
    });
  });

  it.each([
    ["is missing", null, "source.json is missing"],
    ["isn't JSON", "{", "source.json isn't valid JSON"],
    ["has no title", { ...SOURCE, title: "" }, "source.json: the title is missing"],
    ["has no language", { ...SOURCE, language: "English" }, "language isn't a language tag"],
    [
      "has no translationLanguage",
      { ...SOURCE, translationLanguage: undefined },
      "translationLanguage isn't a language tag",
    ],
  ])("stops when source.json %s", (_, source, message) => {
    expect(refused({ "a.csv": row(",a,b") }, source)).toContain(message);
  });
});

describe("VOC-15: IDs", () => {
  it("fills in missing ones from the table and the word, numbered if taken", async () => {
    const { items, table, stdout } = await build({
      "At home.csv": row(
        [
          ",board game,Brettspiel",
          "at-home/bank,shore,Ufer",
          ",Bank!,Bank",
          ",bank,Ufer",
          ",Café crème,Kaffee",
          ",don't,nicht",
          ",日本,Japan",
        ].join("\n"),
      ),
    });
    const ids = ["board-game", "bank", "bank-2", "bank-3", "cafe-creme", "dont", "word"];
    expect(items.map((item: { id: string }) => item.id)).toEqual(ids.map((id) => `at-home/${id}`));
    expect(table("At home.csv")).toContain("at-home/board-game,board game,Brettspiel\n");
    expect(stdout).toBe("learn.json: 7 words from 1 table.\nwords/At home.csv: 6 new IDs.\n");
  });

  it("changes nothing else in a table", async () => {
    const text =
      '\uFEFFword;note;id;translation;x-own\r\n"a ""b""";  spaced ;;eins;"1; 2"\r\n' +
      'c;;"";zwei;\r\n;;;;\r\nd;;keep/d;drei;\r\ne;"two\r\nlines"; ;vier';
    const { table } = await build({ "t.csv": text });
    expect(table("t.csv")).toBe(
      '\uFEFFword;note;id;translation;x-own\r\n"a ""b""";  spaced ;t/a-b;eins;"1; 2"\r\n' +
        'c;;t/c;zwei;\r\n;;;;\r\nd;;keep/d;drei;\r\ne;"two\r\nlines";t/e;vier',
    );
  });

  it("adds the cell when a row ends before the id column", async () => {
    const { table } = await build({
      "t.csv": "word,translation,note,id\nstool,Hocker\npan,Pfanne,,\n",
    });
    expect(table("t.csv")).toBe(
      "word,translation,note,id\nstool,Hocker,,t/stool\npan,Pfanne,,t/pan\n",
    );
  });

  it("keeps them when a word is corrected, and leaves a complete table alone", async () => {
    const repo = await build({ "t.csv": row(",boardgame,Brettspiel") });
    const corrected = repo.table("t.csv").replace(",boardgame", ",board game");
    repo.write("t.csv", corrected);
    expect(repo.run()).toMatchObject({
      status: 0,
      stdout: "learn.json: 1 word from 1 table.\n",
    });
    expect(repo.table("t.csv")).toBe(corrected);
  });

  it("stay within the format's length", async () => {
    const long = "x".repeat(200);
    const { items } = await build({ "t.csv": row(`,${long},a\n,${long},b`) });
    expect(items[1].id).toBe(`${items[0].id}-2`);
  });
});

describe("VOC-16: reasons to stop", () => {
  it("names every row that is wrong, across tables", () => {
    const stderr = refused({
      "a.csv": row("a/x,one,eins\n,,zwei\n,three,\n,four,vier"),
      "b.csv": row("a/x,five,fünf\nB x,six,sechs\n, four ,vier"),
    });
    expect(stderr.split("\n").slice(0, -3)).toEqual([
      "words/a.csv, row 3: the word is missing.",
      "words/a.csv, row 4: the translation is missing.",
      expect.stringContaining('words/b.csv, row 3: the ID "B x" isn\'t valid.'),
      'words/b.csv, row 2: the same ID, "a/x", as words/a.csv, row 2.',
      'words/b.csv, row 4: the same word and translation, "four" and "vier", as words/a.csv, row 5.',
    ]);
  });

  it("takes the same word with another translation", async () => {
    const { items } = await build({ "a.csv": row(",bank,Bank\n,bank,Ufer") });
    expect(items).toHaveLength(2);
  });

  it("counts rows as a spreadsheet does, with a cell of several lines as one row", () => {
    const table = 'id,word,translation,note\n,a,b,"1\n2\n3"\n\n,c,,\n';
    expect(refused({ "a.csv": table })).toContain("row 4: the translation is missing.");
  });

  it("has the format's limits", async () => {
    const fields = kindOf("vocab")?.fields as Record<
      string,
      { maxLength?: number; maxItems?: number; items?: { maxLength: number } }
    >;
    const header = "id,word,translation,accept,example,exampleTranslation,note\n";
    const lengths = {
      word: fields.word?.maxLength,
      translation: fields.translation?.maxLength,
      accept: fields.accept?.items?.maxLength,
      example: fields.example?.maxLength,
      exampleTranslation: fields.exampleTranslation?.maxLength,
      note: fields.note?.maxLength,
    };
    // Characters outside the BMP count once, as in the format.
    const cells = (over?: string) =>
      Object.entries(lengths).map(([name, max = 0]) => "🎲".repeat(name === over ? max + 1 : max));
    await build({ "a.csv": `${header}${["", ...cells()].join(",")}\n` });
    for (const name of Object.keys(lengths)) {
      const table = `${header}${["", ...cells(name)].join(",")}\n`;
      expect(refused({ "a.csv": table })).toContain(`row 2: the ${name} is longer than`);
    }
    const accept = (count: number) =>
      `id,word,translation,accept\n,a,b,${Array.from({ length: count }, (_, i) => `a${i}`).join("|")}\n`;
    const most = fields.accept?.maxItems ?? 0;
    await build({ "a.csv": accept(most) });
    expect(refused({ "a.csv": accept(most + 1) })).toContain("accept has more than 10 entries");
  });

  it("stops at more than 10,000 words, and at more than 5 MB", async () => {
    const list = (count: number, note = "") =>
      `id,word,translation,note\n${Array.from({ length: count }, (_, i) => `,w${i},t${i},${note}`).join("\n")}`;
    const { items } = await build({ "a.csv": list(10_000) });
    expect(items).toHaveLength(10_000);
    expect(refused({ "a.csv": list(10_001) })).toContain("The list has 10,001 words.");
    expect(refused({ "a.csv": list(3000, "x".repeat(2000)) })).toContain("larger than 5 MB");
  });

  it("stops without any words", () => {
    expect(refused({})).toContain("words/ has no table with words.");
    expect(refused({ "a.csv": "id,word,translation\n" })).toContain("no table with words");
  });
});
