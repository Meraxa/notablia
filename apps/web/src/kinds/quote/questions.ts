// The questions a quote can start with: which work it is from, and what its
// key phrase is (docs/architecture/quotes.md, QUO-1 to QUO-6).
import { isSpaceless } from "@notablia/feed/quote";
import { shuffled, wayToPractise } from "@notablia/scheduler";
import { toString as plainText } from "mdast-util-to-string";
import { parseMarkdown } from "@/lib/markdown";
import { hideNames, isNamed } from "../concept/answers";
import { prepare } from "../vocab/answers";
import type { QuoteContent } from ".";
import { placePhrase } from "./phrase";

type Work = QuoteContent["work"];

/** What a quote's card asks before it shows everything (QUO-4). */
export type QuoteQuestion =
  /** The works to choose from, the right one among them, in alphabetical order (QUO-5). */
  { ask: "work"; works: readonly string[] } | { ask: "phrase"; phrase: string };

/** How many other works a quote needs to be guessed (QUO-2), and how many are offered at most. */
const LEAST_OTHERS = 2;
const MOST_OTHERS = 3;

/**
 * What a work is called: its title, also without a subtitle, and its author,
 * also by the last name alone.
 */
function namesOf({ title, author }: Work): string[] {
  const names = [title, title.split(/[:–—]/)[0], author, author?.trim().split(/\s+/).at(-1)];
  return names.flatMap((name) => (name && prepare(name) !== "" ? [name] : []));
}

/** Whether the quote names its own work, as whole words, also with an "s" at the end (QUO-2). */
function namesItsWork({ text, work }: QuoteContent): boolean {
  const names = namesOf(work);
  const root = parseMarkdown(text);
  const read = plainText(root);
  hideNames(root, names);
  return (
    plainText(root) !== read ||
    names.some((name) => isSpaceless(name) && read.normalize("NFC").includes(name.normalize("NFC")))
  );
}

/** Whether the quote can ask for its phrase (QUO-3): it has a place, and the work doesn't say it. */
function hasGap({ text, work, phrase }: QuoteContent): boolean {
  if (phrase === null || !placePhrase(parseMarkdown(text), phrase, "gap")) return false;
  const said = prepare(`${work.title} ${work.author ?? ""}`);
  return isSpaceless(phrase)
    ? !said.includes(prepare(phrase))
    : !` ${said} `.includes(` ${prepare(phrase)} `);
}

/** The titles of the other works of the same type, each once, in an order every device has. */
function otherWorks({ type, title }: Work, works: readonly Work[]): string[] {
  const others = new Map<string, string>();
  const own = prepare(title);
  for (const work of works) {
    const key = prepare(work.title);
    if (work.type !== type || key === own) continue;
    const known = others.get(key);
    if (known === undefined || work.title < known) others.set(key, work.title);
  }
  return [...others].sort(([a], [b]) => (a < b ? -1 : 1)).map(([, other]) => other);
}

/**
 * What the quote asks this time, or null when it comes to read (QUO-1). The
 * draw follows from its skill and the number of its feedback, so it is the
 * same all day and on every device. `works` are those of all the user's quotes.
 */
export function questionFor(
  quote: QuoteContent,
  skillId: string,
  feedback: number,
  works: readonly Work[],
): QuoteQuestion | null {
  const { work, phrase } = quote;
  const others = namesItsWork(quote) ? [] : otherWorks(work, works);
  const way = wayToPractise(skillId, feedback, [
    "read" as const,
    ...(others.length >= LEAST_OTHERS ? ["work" as const] : []),
    ...(hasGap(quote) ? ["phrase" as const] : []),
  ]);
  if (way === "phrase" && phrase !== null) return { ask: "phrase", phrase };
  if (way !== "work") return null;
  const offered = shuffled(`${skillId}\n${feedback}`, others).slice(0, MOST_OTHERS);
  const sorted = [work.title, ...offered].sort((a, b) => a.localeCompare(b, "en"));
  return { ask: "work", works: sorted };
}

/** Whether what the user chose or typed is right (QUO-5, QUO-6). */
export function isAnswer(question: QuoteQuestion, { title }: Work, given: string): boolean {
  return question.ask === "work" ? given === title : isNamed(given, [question.phrase]);
}
