// Builds learn.json from a vocabulary list kept as tables, for the notablia app.
//
//   node vocabulary.mjs
//
// It reads source.json and words/*.csv next to this file, gives each new word
// an ID, which it writes into its table, and writes learn.json. If anything is
// wrong, it names the table and the row and writes nothing. Needs only Node.
//
// The rules: https://docs.notablia.dev/architecture/vocabulary/ (VOC-13 to VOC-16)
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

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
  return source;
}

/** Ends the run without having written anything. */
function stop() {
  const shown = problems.slice(0, 50);
  if (problems.length > shown.length) shown.push(`… and ${problems.length - shown.length} more.`);
  console.error(`${shown.join("\n")}\n\nNothing was written.`);
  process.exit(1);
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
const { translationLanguage, ...feedSource } = source;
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

console.log(`learn.json: ${count(words.length, "word")} from ${count(tables.length, "table")}.`);
for (const { name, newIds } of tables) {
  if (newIds.length > 0) console.log(`${name}: ${count(newIds.length, "new ID")}.`);
}
