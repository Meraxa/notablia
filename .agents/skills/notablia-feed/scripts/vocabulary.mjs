// Builds learn.json from a vocabulary list kept as tables, for the notablia app.
//
//   node vocabulary.mjs [--sounds [--yes]]
//
// It reads source.json and words/*.csv next to this file, gives each new word
// an ID, which it writes into its table, and writes learn.json. If anything is
// wrong, it names the table and the row and writes nothing. Needs only Node.
//
// A word's sound is the file in sounds/ that is named by its ID, such as
// sounds/kitchen/board-game.mp3, and its picture the one in images/, such as
// images/kitchen/board-game.webp. --sounds makes the missing ones with a
// generated voice, through the AWS CLI and Amazon Polly, after asking; --yes
// answers beforehand.
//
// The rules: https://docs.notablia.dev/architecture/vocabulary/ (VOC-13 to
// VOC-16, VOC-27, VOC-28 and VOC-31)
import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";
import { createInterface } from "node:readline/promises";
import { parseArgs, promisify } from "node:util";

const ROOT = import.meta.dirname;

/** The columns, and how many characters notablia allows in each. */
const COLUMNS = {
  id: 128,
  word: 200,
  translation: 200,
  accept: 200, // each entry
  example: 1000,
  exampleTranslation: 1000,
  note: 2000,
};
const REQUIRED = ["id", "word", "translation"];
const MAX_ACCEPT = 10;
const MAX_WORDS = 10_000;
const MAX_BYTES = 5 * 1024 * 1024;
const ID = /^[a-z0-9][a-z0-9._/-]*$/;
const LANGUAGE = /^[A-Za-z]{2,3}(-[A-Za-z0-9]{2,8})*$/;
const MB = 1024 * 1024;
/** The files a word can have: their folder, how they end, and how many MB each may have. */
const SOUNDS = { folder: "sounds", one: "sound", ending: /^(.+)\.(?:mp3|m4a|ogg|webm)$/, maxMb: 4 };
const IMAGES = {
  folder: "images",
  one: "picture",
  ending: /^(.+)\.(?:avif|webp|png|jpe?g)$/,
  maxMb: 2,
};
const MAX_FILES_MB = 300;
/** Pictures larger than this on average are worth making smaller: every device keeps them all. */
const LARGE_IMAGE_BYTES = 100 * 1000;
/** Polly's voices from the most natural to the plainest, and who speaks English by default. */
const ENGINES = ["generative", "neural", "standard"];
const ENGLISH_VOICE = "Joanna";
const VOICES_AT_ONCE = 4;

const problems = [];
const count = (number, one) => `${number.toLocaleString("en")} ${one}${number === 1 ? "" : "s"}`;
const length = (text) => [...text].length;
/** Plain text: one line, without doubled spaces. */
const plain = (text) => text.normalize("NFC").replace(/\s+/g, " ").trim();
const markdown = (text) => text.normalize("NFC").replace(/\r\n?/g, "\n").trim();

/** A file's text with its byte order mark, if any, so it can be written back as it was. */
function readText(name) {
  try {
    const decoder = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });
    return decoder.decode(readFileSync(path.join(ROOT, name)));
  } catch (error) {
    if (error.code !== "ERR_ENCODING_INVALID_ENCODED_DATA") throw error;
    problems.push(`${name}: this isn't a UTF-8 file. Save it as CSV in UTF-8.`);
    return null;
  }
}

/**
 * Splits a table into rows of cells. Each cell has its text and where it
 * stands in the file, and each row where it ends, so that an ID can be written
 * without touching anything else.
 */
function parseTable(name, text) {
  const rows = [];
  let at = text.startsWith("\uFEFF") ? 1 : 0;
  // Spreadsheets in German separate columns by semicolons; no column name has one.
  const separator = /^[^\r\n]*/.exec(text)[0].includes(";") ? ";" : ",";
  const ends = (char) => char === undefined || char === "\n" || char === "\r";
  const skipSpaces = () => {
    while (text[at] === " " || text[at] === "\t") at++;
  };

  while (at < text.length) {
    const cells = [];
    for (;;) {
      const start = at;
      let value = "";
      skipSpaces();
      if (text[at] === '"') {
        at++;
        for (;;) {
          const quote = text.indexOf('"', at);
          if (quote === -1) {
            problems.push(`${name}, row ${rows.length + 1}: a quotation mark is never closed.`);
            return null;
          }
          value += text.slice(at, quote);
          at = quote + 1;
          if (text[at] !== '"') break;
          value += '"';
          at++;
        }
        skipSpaces();
        if (!ends(text[at]) && text[at] !== separator) {
          problems.push(
            `${name}, row ${rows.length + 1}: there is text after a closing quotation mark. A quotation mark inside a quoted cell is written twice.`,
          );
          return null;
        }
      } else {
        while (!ends(text[at]) && text[at] !== separator) at++;
        value = text.slice(start, at);
      }
      cells.push({ value, start, end: at });
      if (text[at] !== separator) break;
      at++;
    }
    rows.push({ cells, end: at });
    if (text[at] === "\r") at++;
    if (text[at] === "\n") at++;
  }
  return { separator, rows };
}

/** The position of each known column, or null when the first row isn't right (VOC-13). */
function readHeader(name, header) {
  const columns = new Map();
  const before = problems.length;
  for (const [index, cell] of (header?.cells ?? []).entries()) {
    const column = cell.value.trim();
    if (column === "" || column.startsWith("x-")) continue;
    if (!Object.hasOwn(COLUMNS, column)) {
      problems.push(
        `${name}: the column "${column}" is unknown. The columns are ${Object.keys(COLUMNS).join(", ")}; a name that starts with x- is ignored.`,
      );
    } else if (columns.has(column)) {
      problems.push(`${name}: the column "${column}" is there twice.`);
    }
    columns.set(column, index);
  }
  for (const column of REQUIRED) {
    if (!columns.has(column)) problems.push(`${name}: the column "${column}" is missing.`);
  }
  return problems.length === before ? columns : null;
}

/** The words of a table, each with where it stands, for problems and for its ID. */
function readTable(name) {
  const text = readText(name);
  const parsed = text === null ? null : parseTable(name, text);
  const columns = parsed && readHeader(name, parsed.rows[0]);
  const table = { name, text, words: [] };
  if (!columns) return table;

  const named = parsed.rows[0].cells.map((cell) => cell.value.trim() !== "");
  for (const [index, row] of parsed.rows.entries()) {
    if (index === 0 || row.cells.every((cell) => cell.value.trim() === "")) continue;
    const where = `${name}, row ${index + 1}`;
    const problem = (message) => problems.push(`${where}: ${message}`);
    if (row.cells.some((cell, i) => !named[i] && cell.value.trim() !== "")) {
      problem(
        `there are more cells than columns. Put a cell with a "${parsed.separator}" in quotation marks.`,
      );
      continue;
    }
    const cell = (column) => row.cells[columns.get(column)]?.value ?? "";
    const word = {
      where,
      row,
      id: cell("id").trim(),
      word: plain(cell("word")),
      translation: plain(cell("translation")),
      accept: cell("accept").split("|").map(plain).filter(Boolean),
      example: markdown(cell("example")),
      exampleTranslation: markdown(cell("exampleTranslation")),
      note: markdown(cell("note")),
    };
    for (const column of ["word", "translation"]) {
      if (word[column] === "") problem(`the ${column} is missing.`);
    }
    if (word.id !== "" && !ID.test(word.id)) {
      problem(
        `the ID "${word.id}" isn't valid. It has only a-z, 0-9, -, _, . and /, and starts with a letter or digit.`,
      );
    }
    for (const [column, max] of Object.entries(COLUMNS)) {
      if ([word[column]].flat().some((value) => length(value) > max)) {
        problem(`the ${column} is longer than ${count(max, "character")}.`);
      }
    }
    if (word.accept.length > MAX_ACCEPT) problem(`accept has more than ${MAX_ACCEPT} entries.`);
    table.words.push(word);
  }

  /** Where a row's ID goes: into its cell, or at the end of a row that is too short to have one. */
  table.idAt = (row) => {
    const index = columns.get("id");
    const existing = row.cells[index];
    if (existing) return { start: existing.start, end: existing.end, before: "" };
    const before = parsed.separator.repeat(index - row.cells.length + 1);
    return { start: row.end, end: row.end, before };
  };
  return table;
}

/** A text as a part of an ID: "Café au lait" is cafe-au-lait. */
const slug = (text) =>
  text
    .normalize("NFKD")
    .replace(/[\p{M}'’]/gu, "")
    .toLowerCase()
    .replace(/ß/g, "ss")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

/** Gives each word without an ID one from its table and its word (VOC-15). */
function fillIds(tables) {
  const taken = new Set(tables.flatMap((table) => table.words.map((word) => word.id)));
  for (const table of tables) {
    const topic = slug(path.basename(table.name).replace(/\.csv$/i, "")) || "words";
    table.newIds = table.words.filter((word) => word.id === "");
    for (const word of table.newIds) {
      const base = `${topic}/${slug(word.word) || "word"}`.slice(0, 120).replace(/[-/]+$/, "");
      word.id = base;
      for (let number = 2; taken.has(word.id); number++) word.id = `${base}-${number}`;
      taken.add(word.id);
    }
  }
}

/** Names each row whose `key` an earlier row has (VOC-16). */
function findRepeats(words, key, message) {
  const seen = new Map();
  for (const word of words) {
    const value = key(word);
    if (value === null) continue;
    const first = seen.get(value);
    if (first) problems.push(`${word.where}: ${message(word)} as ${first.where}.`);
    else seen.set(value, word);
  }
}

/** source.json, with the languages of the words (VOC-14). */
function readSource() {
  if (!existsSync(path.join(ROOT, "source.json"))) {
    problems.push(
      `source.json is missing. It belongs next to this tool, in ${ROOT}, with the title, language and translationLanguage of the list.`,
    );
    return null;
  }
  const text = readText("source.json");
  if (text === null) return null;
  let source;
  try {
    source = JSON.parse(text.replace(/^\uFEFF/, ""));
  } catch (error) {
    problems.push(`source.json isn't valid JSON: ${error.message}`);
    return null;
  }
  if (typeof source !== "object" || source === null || Array.isArray(source)) {
    problems.push("source.json isn't an object.");
    return null;
  }
  if (typeof source.title !== "string" || source.title.trim() === "") {
    problems.push("source.json: the title is missing.");
  }
  for (const field of ["language", "translationLanguage"]) {
    if (typeof source[field] !== "string" || !LANGUAGE.test(source[field])) {
      problems.push(`source.json: ${field} isn't a language tag, such as en or de.`);
    }
  }
  if (source.voice !== undefined && typeof source.voice !== "string") {
    problems.push("source.json: voice isn't the name of a voice, such as Joanna.");
  }
  return source;
}

/** The files in a folder by the ID of their word, and those of no word (VOC-27, VOC-31). */
function findFiles(words, { folder: name, one, ending }) {
  const ids = new Set(words.map((word) => word.id));
  const files = new Map();
  const others = [];
  const folder = path.join(ROOT, name);
  const entries = existsSync(folder)
    ? readdirSync(folder, { recursive: true, withFileTypes: true })
    : [];
  for (const entry of entries) {
    if (!entry.isFile() || entry.name.startsWith(".")) continue;
    const file = path.relative(folder, path.join(entry.parentPath, entry.name));
    const inFolder = file.split(path.sep).join("/");
    const src = `${name}/${inFolder}`;
    const id = ending.exec(inFolder)?.[1];
    if (!ids.has(id)) others.push(src);
    else if (files.has(id)) {
      problems.push(`"${id}" has two ${one}s, ${files.get(id)} and ${src}. Keep one.`);
    } else files.set(id, src);
  }
  return { files, others: others.sort() };
}

/** The media object of each word that has such a file, by its ID (MEDIA-1); `sizes` gets their bytes. */
function readFiles(files, { maxMb }, sizes) {
  const objects = new Map();
  for (const [id, src] of files) {
    const bytes = readFileSync(path.join(ROOT, src));
    const sha256 = createHash("sha256").update(bytes).digest("hex");
    if (bytes.length === 0) problems.push(`${src} is empty.`);
    if (bytes.length > maxMb * MB) problems.push(`${src} is larger than ${maxMb} MB.`);
    objects.set(id, { src, sha256 });
    sizes.set(sha256, bytes.length);
  }
  return objects;
}

const sum = (sizes) => [...sizes.values()].reduce((total, size) => total + size, 0);

/** Ends the run with a reason that isn't in the tables. */
function fail(message) {
  console.error(message);
  process.exit(1);
}

async function aws(...args) {
  try {
    return (await promisify(execFile)("aws", args, { maxBuffer: 64 * 1024 * 1024 })).stdout;
  } catch (error) {
    if (error.code === "ENOENT") {
      return fail(
        "--sounds needs the AWS CLI, signed in to an account: https://aws.amazon.com/cli/",
      );
    }
    throw new Error(String(error.stderr ?? "").trim() || error.message);
  }
}

/** The voice of source.json, or an American one, with the most natural way it speaks (VOC-28). */
async function findVoice(source) {
  const name = source.voice ?? (/^en\b/i.test(source.language) ? ENGLISH_VOICE : undefined);
  if (!name) {
    fail(
      `source.json names no voice for "${source.language}". Add "voice", with a name from https://docs.aws.amazon.com/polly/latest/dg/available-voices.html`,
    );
  }
  const { Voices: voices } = JSON.parse(await aws("polly", "describe-voices", "--output", "json"));
  const voice = voices.find(({ Id }) => Id === name);
  const engine = ENGINES.find((candidate) => voice?.SupportedEngines.includes(candidate));
  if (!engine) fail(`Amazon Polly has no voice "${name}" in the region of your AWS CLI.`);
  return { name, engine };
}

async function confirmed(question) {
  if (options.yes) return true;
  if (!process.stdin.isTTY || !process.stdout.isTTY) {
    fail(`${question}\nNobody can answer here. Add --yes to go on.`);
  }
  const lines = createInterface({ input: process.stdin, output: process.stdout });
  const answer = await lines.question(`${question} (y/n) `);
  lines.close();
  return /^y(es)?$/i.test(answer.trim());
}

/** Makes a sound for each of these words with a generated voice, after asking (VOC-28). */
async function makeSounds(words, source) {
  if (words.length === 0) return console.log("Every word has a sound already.");
  const queue = words.map(({ id, word }) => ({
    file: path.join(ROOT, "sounds", `${id}.mp3`),
    text: plain(word.replace(/\([^)]*\)/g, " ")) || word,
    id,
  }));
  const strange = queue.find(({ id }) => path.posix.normalize(id) !== id);
  if (strange) fail(`The ID "${strange.id}" can't name a file. Add this word's sound by hand.`);
  const { name, engine } = await findVoice(source);
  const characters = queue.reduce((sum, { text }) => sum + length(text), 0);
  const question = `Make ${count(queue.length, "sound")} with the voice ${name} (${engine})? Amazon Polly bills ${count(characters, "character")} to your AWS account.`;
  if (!(await confirmed(question))) fail("No sound was made.");

  let made = 0;
  let failure;
  const next = queue.values();
  await Promise.all(
    Array.from({ length: VOICES_AT_ONCE }, async () => {
      for (const { file, text } of next) {
        if (failure) return;
        const part = `${file}.part`;
        mkdirSync(path.dirname(file), { recursive: true });
        try {
          await aws(
            ...["polly", "synthesize-speech", "--output-format", "mp3"],
            ...["--engine", engine, "--voice-id", name, `--text=${text}`, part],
          );
          renameSync(part, file);
        } catch (error) {
          failure ??= `"${text}": ${error.message}`;
          rmSync(part, { force: true });
          return;
        }
        made++;
        if (made % 100 === 0) console.log(`  ${made} of ${queue.length}`);
      }
    }),
  );
  console.log(`${count(made, "sound")} made in sounds/.`);
  if (failure) fail(`${failure}\n\nRun it again to make the rest.`);
}

/** Ends the run without having written anything. */
function stop() {
  const shown = problems.slice(0, 50);
  if (problems.length > shown.length) shown.push(`… and ${problems.length - shown.length} more.`);
  console.error(`${shown.join("\n")}\n\nNothing was written.`);
  process.exit(1);
}

let options;
try {
  options = parseArgs({
    options: { sounds: { type: "boolean" }, yes: { type: "boolean" } },
  }).values;
} catch (error) {
  fail(error.message);
}

const source = readSource();
const names = existsSync(path.join(ROOT, "words"))
  ? readdirSync(path.join(ROOT, "words"))
      .filter((name) => /\.csv$/i.test(name) && !name.startsWith("."))
      .sort((a, b) => (a < b ? -1 : 1))
  : [];
const tables = names.map((name) => readTable(`words/${name}`));
const words = tables.flatMap((table) => table.words);

if (words.length === 0 && problems.length === 0) problems.push("words/ has no table with words.");
if (words.length > MAX_WORDS) {
  problems.push(
    `The list has ${count(words.length, "word")}. notablia takes at most ${count(MAX_WORDS, "word")}: split it into two repositories.`,
  );
}
findRepeats(
  words,
  (word) => word.id || null,
  (word) => `the same ID, "${word.id}",`,
);
findRepeats(
  words,
  (word) => (word.word && word.translation ? JSON.stringify([word.word, word.translation]) : null),
  (word) => `the same word and translation, "${word.word}" and "${word.translation}",`,
);
if (problems.length > 0) stop();

fillIds(tables);
let sounds = findFiles(words, SOUNDS);
const images = findFiles(words, IMAGES);
if (problems.length > 0) stop();
if (options.sounds) {
  await makeSounds(
    words.filter((word) => !sounds.files.has(word.id)),
    source,
  );
  sounds = findFiles(words, SOUNDS);
}
const soundSizes = new Map();
const imageSizes = new Map();
const spoken = readFiles(sounds.files, SOUNDS, soundSizes);
const pictured = readFiles(images.files, IMAGES, imageSizes);
if (sum(soundSizes) + sum(imageSizes) > MAX_FILES_MB * MB) {
  problems.push(
    `The sounds and pictures are larger than ${MAX_FILES_MB} MB together, the most notablia takes.`,
  );
}
if (problems.length > 0) stop();

const { translationLanguage, voice: _voice, ...feedSource } = source;
const items = words.map((word) => ({
  id: word.id,
  kind: "vocab",
  policy: "memorize",
  word: word.word,
  translation: word.translation,
  language: source.language,
  translationLanguage,
  ...(word.accept.length > 0 && { accept: word.accept }),
  ...(word.example && { example: word.example }),
  ...(word.exampleTranslation && { exampleTranslation: word.exampleTranslation }),
  ...(word.note && { note: word.note }),
  ...(spoken.has(word.id) && { sound: spoken.get(word.id) }),
  ...(pictured.has(word.id) && { image: pictured.get(word.id) }),
}));
const feed = `{"format":1,"source":${JSON.stringify(feedSource)},"items":[\n${items
  .map((item) => JSON.stringify(item))
  .join(",\n")}\n]}\n`;
if (Buffer.byteLength(feed) > MAX_BYTES) {
  problems.push(
    "learn.json would be larger than 5 MB, the most notablia takes. Split the list into two repositories.",
  );
  stop();
}

for (const table of tables) {
  if (table.newIds.length === 0) continue;
  let text = "";
  let from = 0;
  for (const word of table.newIds) {
    const { start, end, before } = table.idAt(word.row);
    text += table.text.slice(from, start) + before + word.id;
    from = end;
  }
  writeFileSync(path.join(ROOT, table.name), text + table.text.slice(from));
}
writeFileSync(path.join(ROOT, "learn.json"), feed);

const withFiles = [
  ...(spoken.size > 0 ? [`, ${count(spoken.size, "sound")}`] : []),
  ...(pictured.size > 0 ? [`, ${count(pictured.size, "picture")}`] : []),
].join("");
console.log(
  `learn.json: ${count(words.length, "word")} from ${count(tables.length, "table")}${withFiles}.`,
);
for (const { name, newIds } of tables) {
  if (newIds.length > 0) console.log(`${name}: ${count(newIds.length, "new ID")}.`);
}
const average = sum(imageSizes) / imageSizes.size;
if (average > LARGE_IMAGE_BYTES) {
  console.log(
    `The pictures have ${Math.round(average / 1000)} KB on average, and every device keeps them all. How to make them smaller: https://docs.notablia.dev/guide/authors/add-pictures/#keep-them-small`,
  );
}
const others = [...images.others, ...sounds.others];
if (others.length > 0) {
  const shown = others.slice(0, 10).join("\n  ");
  const more = others.length > 10 ? `\n  … and ${others.length - 10} more` : "";
  console.log(`Left out, since no word has this ID or notablia can't use it:\n  ${shown}${more}`);
}
