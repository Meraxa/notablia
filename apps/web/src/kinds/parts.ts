// The parts of a list, a comparison or a diagram that one exercise asks for (EX-9 to
// EX-12). docs/architecture/exercises.md
import { shuffled } from "@notablia/scheduler";
import type { ComparisonShown } from "./comparison";
import type { DiagramShown } from "./diagram";
import type { ListShown } from "./list";

/** The most entries of a list or labels of a diagram, and statements of a comparison, asked at once (EX-9, DIA-7). */
const MOST_ENTRIES = 5;
const MOST_STATEMENTS = 6;

/** What one exercise asks for. */
export interface Asked {
  /** Which part it is, from 1, and how many there are. */
  part: number;
  parts: number;
  /** The entries, statements or labels asked for, by their place in the item, in its order. */
  places: readonly number[];
  /** The same in the order they show. */
  drawn: readonly number[];
}

/** Splits `count` entries into parts of nearly the same size, in their order. */
function chunks(count: number): number[][] {
  const parts = Math.max(1, Math.ceil(count / MOST_ENTRIES));
  const size = Math.floor(count / parts);
  const larger = count % parts;
  return Array.from({ length: parts }, (_, part) => {
    const start = part * size + Math.min(part, larger);
    return Array.from({ length: size + (part < larger ? 1 : 0) }, (_, at) => start + at);
  });
}

/** Deals the statements out side by side, so each part has some of every side (FEED-18). */
function dealt({ sides, statements }: ComparisonShown): number[][] {
  const parts: number[][] = Array.from(
    { length: Math.max(1, Math.ceil(statements.length / MOST_STATEMENTS)) },
    () => [],
  );
  let next = 0;
  for (const side of sides) {
    for (const [place, statement] of statements.entries()) {
      if (statement.side === side) parts[next++ % parts.length]?.push(place);
    }
  }
  return parts.map((places) => places.sort((a, b) => a - b));
}

function partsOf(content: ListShown | ComparisonShown | DiagramShown): number[][] {
  if (content.kind === "comparison") return dealt(content);
  return chunks(content.kind === "list" ? content.entries.length : content.asked.length);
}

/**
 * The part whose turn it is, and the order it shows in: drawn from `seed`,
 * and for a list to put in order never the right one (EX-10).
 */
export function askFor(
  content: ListShown | ComparisonShown | DiagramShown,
  exercise: "order" | "match" | "fill",
  turn: number,
  seed: string,
): Asked {
  const parts = partsOf(content);
  const index = turn % parts.length;
  const places = parts[index] ?? [];
  let drawn = shuffled(seed, places);
  if (exercise === "order" && drawn.every((place, at) => place === places[at])) {
    drawn = [...drawn.slice(1), ...drawn.slice(0, 1)];
  }
  return { part: index + 1, parts: parts.length, places, drawn };
}
