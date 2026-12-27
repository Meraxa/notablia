// Comparing a typed command with the one asked for (EX-6). Only text: nothing
// is ever run. docs/architecture/exercises.md

/** What a shell reads differently in single and in double quotation marks. */
const READ_DIFFERENTLY = /["$`\\!]/;

/**
 * Turns single quotation marks into double ones where a shell reads the text
 * between them alike. Goes from left to right, so an apostrophe inside double
 * ones stays what it is.
 */
function unifyQuotes(command: string): string {
  let unified = "";
  // A character after a backslash, a text in quotation marks, or anything else.
  for (const [part] of command.matchAll(/\\.|"(?:[^"\\]|\\.)*"|'[^']*'|./gsu)) {
    const inside = part.length > 1 && part.startsWith("'") ? part.slice(1, -1) : null;
    unified += inside === null || READ_DIFFERENTLY.test(inside) ? part : `"${inside}"`;
  }
  return unified;
}

/**
 * What both sides are turned into: no spaces around it, no prompt in front,
 * single spaces, and quotation marks that mean the same written alike.
 */
function prepareCommand(command: string): string {
  const plain = command
    .normalize("NFC")
    .replace(/[‘’‚‛]/g, "'")
    .replace(/[“”„‟]/g, '"')
    .trim()
    .replace(/^\$\s+/, "")
    .replace(/\s+/g, " ");
  return unifyQuotes(plain);
}

/** `<file>` or `<commit message>`, with the quotation marks around it if it has any (EX-6). */
const NAME = String.raw`<[\p{L}\p{N}](?:[\p{L}\p{N} _-]*[\p{L}\p{N}])?>`;
const PLACEHOLDER = new RegExp(`"${NAME}"|${NAME}`, "gu");

/** What the user fills in for it: a text in quotation marks, or anything without a space. */
const FILLED_IN = String.raw`(?:"(?:[^"\\]|\\.)+"|'[^']+'|\S+)`;

const literal = (text: string) => text.replace(/[\\^$.*+?()[\]{}|]/g, "\\$&");

/** The pattern that every right answer for a prepared command fits. */
function pattern(command: string): RegExp {
  let source = "";
  let at = -1;
  for (const match of command.matchAll(PLACEHOLDER)) {
    // Two placeholders without anything between them can't be told apart.
    if (match.index !== at)
      source += literal(command.slice(Math.max(at, 0), match.index)) + FILLED_IN;
    at = match.index + match[0].length;
  }
  return new RegExp(`^${source}${literal(command.slice(Math.max(at, 0)))}$`, "u");
}

/** Whether the answer is one of the commands (EX-6). */
export function isCommand(typed: string, commands: readonly string[]): boolean {
  const given = prepareCommand(typed);
  return commands.some((command) => {
    const right = prepareCommand(command);
    return given === right || pattern(right).test(given);
  });
}
