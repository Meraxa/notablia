// Naming a concept from its explanation: which ones can be named, what the
// explanation hides, and which answers are right (EX-4, EX-5, EX-7).
// docs/architecture/exercises.md
import type { Nodes, Root } from "mdast";
import { toString as plainText } from "mdast-util-to-string";
import { parseMarkdown } from "@/lib/markdown";
import { forms, openParentheses, prepare, withoutParentheses } from "../vocab/answers";

/** How many words an explanation needs without the names, to ask for them (EX-4). */
const MIN_WORDS = 3;

/**
 * Whether a concept can be named (EX-4): its term is short and has more than
 * one letter or digit, so "C" isn't right for "C#", and its explanation says
 * something without it.
 */
export function canName(term: string, body: string, accept: readonly string[]): boolean {
  const text = withoutParentheses(term).replace(/\s+/g, " ").trim();
  if (text.split(" ").length > 3 || [...text].length > 40) return false;
  if (prepare(text).replace(/ /g, "").length < 2) return false;
  const root = parseMarkdown(body);
  hideNames(root, [term, ...accept]);
  return wordsOf(plainText(root)).length >= MIN_WORDS;
}

/** Whether the answer is one of the names (EX-7). */
export function isNamed(typed: string, names: readonly string[]): boolean {
  const given = prepare(openParentheses(typed));
  return names.some((name) => forms(name).includes(given));
}

/** What stands for a name that is taken out of an explanation (EX-5). */
const GAP = "…";

/** A word of a text, as it is compared, and where it stands. */
interface Word {
  text: string;
  start: number;
  end: number;
}

function wordsOf(text: string): Word[] {
  return [...text.matchAll(/[\p{L}\p{N}][\p{L}\p{N}\p{M}'’‘ʼ`´]*/gu)].map((match) => {
    // An apostrophe at the end is a quotation mark.
    const word = match[0].replace(/['’‘ʼ`´]+$/, "");
    return { text: prepare(word), start: match.index, end: match.index + word.length };
  });
}

/** A name to hide: its words as they are compared, and the signs around them, as in "C#" or ".NET". */
interface HiddenName {
  words: string[];
  before: string;
  after: string;
}

/** The names with and without what they have in parentheses, that one too, the longest first. */
function hiddenNames(names: readonly string[]): HiddenName[] {
  return names
    .flatMap((name) => [
      withoutParentheses(name),
      openParentheses(name),
      ...[...name.matchAll(/\(([^()]*)\)/g)].map((match) => match[1] ?? ""),
    ])
    .map((name) => ({
      words: prepare(name).split(" "),
      before: /^[^\p{L}\p{N}\s]*/u.exec(name.trim())?.[0] ?? "",
      after: /[^\p{L}\p{N}\s]*$/u.exec(name.trim())?.[0] ?? "",
    }))
    .filter(({ words }) => words[0] !== "")
    .sort((a, b) => b.words.length - a.words.length);
}

/** Where the names stand in the text: whole words, the last one also with an "s" at its end. */
function findNames(text: string, names: readonly HiddenName[]): { start: number; end: number }[] {
  const words = wordsOf(text);
  const found: { start: number; end: number }[] = [];
  for (let at = 0; at < words.length; ) {
    const name = names.find((hidden) =>
      hidden.words.every((part, index) => {
        const word = words[at + index]?.text;
        return word === part || (index === hidden.words.length - 1 && word === `${part}s`);
      }),
    );
    const first = words[at];
    const last = name && words[at + name.words.length - 1];
    if (first && last) {
      const { before, after } = name;
      const start = text.endsWith(before, first.start) ? first.start - before.length : first.start;
      const end = text.startsWith(after, last.end) ? last.end + after.length : last.end;
      found.push({ start, end });
    }
    at += name?.words.length ?? 1;
  }
  return found;
}

/** A text of the tree. */
type Leaf = { value: string };

/** The texts below a node, in reading order. */
function leavesOf(node: Nodes): Leaf[] {
  if ("value" in node) return [node];
  // Not a word of its own, but it parts the ones around it.
  if (node.type === "break" || node.type === "image" || node.type === "imageReference") {
    return [{ value: "\n" }];
  }
  return "children" in node ? node.children.flatMap(leavesOf) : [];
}

/** Takes the names out of texts that read as one, also where one runs across emphasis. */
function hideIn(leaves: readonly Leaf[], names: readonly HiddenName[]) {
  const found = findNames(leaves.map((leaf) => leaf.value).join(""), names);
  let offset = 0;
  for (const leaf of leaves) {
    const from = offset;
    const { value } = leaf;
    offset += value.length;
    let shown = "";
    let at = 0;
    for (const { start, end } of found) {
      if (end <= from || start >= offset) continue;
      // A name that began in an earlier text already has its gap there.
      shown += value.slice(at, Math.max(at, start - from)) + (start >= from ? GAP : "");
      at = Math.min(value.length, end - from);
    }
    leaf.value = shown + value.slice(at);
  }
}

/** The nodes whose texts read as one. */
const READ_AS_ONE: ReadonlySet<string> = new Set(["paragraph", "heading", "tableCell"]);

/**
 * Takes a concept's names out of its explanation, which then asks for them
 * (EX-5): each shows as "…". Links lose their address, which often holds the
 * name. Changes the tree it is given.
 */
export function hideNames(root: Root, names: readonly string[]) {
  const hidden = hiddenNames(names);
  const visit = (node: Nodes, inside: boolean) => {
    const readAsOne = READ_AS_ONE.has(node.type);
    if (readAsOne) hideIn(leavesOf(node), hidden);
    else if (!inside && "value" in node) hideIn([node], hidden);
    if ("url" in node) node.url = "";
    if ("alt" in node && node.alt) {
      const alt = { value: node.alt };
      hideIn([alt], hidden);
      node.alt = alt.value;
    }
    if ("children" in node) for (const child of node.children) visit(child, inside || readAsOne);
  };
  visit(root, false);
}
