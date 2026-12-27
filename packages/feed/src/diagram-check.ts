// What a diagram's schema can't say (FEED-19 to FEED-21).
// docs/architecture/feed-format.md
import { askedLabels, flowRows, withNormalizedLabels } from "./diagram.ts";
import type { DiagramContent, DiagramItem } from "./kinds/diagram.ts";

/** What fits on a card (FEED-20). */
const MAX_SIDES = 4;
const MAX_MESSAGES = 12;
const MAX_ROWS = 8;
const MAX_IN_ROW = 4;
const MAX_BESIDE = 3;
/** The fewest labels to ask for: with two, nobody could make two mistakes. */
const MIN_ASKED = 3;

const quoted = (text: string) => `"${text}"`;

/**
 * FEED-19 to FEED-21: returns the first problem's sentence with what stands
 * between it and the item's position, such as `.boxes[1] repeats …` or `: 5
 * boxes stand next to each other …`.
 */
export function checkDiagram(item: DiagramItem): string | undefined {
  const diagram = withNormalizedLabels(item);
  return (
    checkNames(diagram) ??
    checkSize(diagram) ??
    // Nothing is asked of a diagram that is only looked up.
    (item.policy === "memorize" ? checkAsked(diagram) : undefined)
  );
}

/** FEED-19: the arrows and `hide` name what is there, and nothing is there twice. */
function checkNames({ type, boxes, arrows, hide }: DiagramContent): string | undefined {
  for (const [at, box] of boxes.entries()) {
    if (box === "") return `.boxes[${at}] is empty.`;
    const first = boxes.indexOf(box);
    if (first < at) return `.boxes[${at}] repeats boxes[${first}], ${quoted(box)}.`;
  }
  for (const [at, { from, to, text }] of arrows.entries()) {
    if (!boxes.includes(from)) return `.arrows[${at}].from names no box, ${quoted(from)}.`;
    if (!boxes.includes(to)) return `.arrows[${at}].to names no box, ${quoted(to)}.`;
    if (text === "") return `.arrows[${at}].text is empty.`;
    if (from === to) return `.arrows[${at}] leads from ${quoted(from)} to itself.`;
    if (type === "sequence") {
      if (text === undefined) return `.arrows[${at}].text is missing.`;
      continue;
    }
    const first = arrows.findIndex((arrow) => arrow.from === from && arrow.to === to);
    if (first < at) {
      return `.arrows[${at}] leads from ${quoted(from)} to ${quoted(to)} again, like arrows[${first}]. Write both texts on one arrow.`;
    }
  }
  const alone = boxes.find((box) => arrows.every(({ from, to }) => from !== box && to !== box));
  if (alone !== undefined) {
    return `.boxes[${boxes.indexOf(alone)}] has no arrow, ${quoted(alone)}.`;
  }
  const labels = [...boxes, ...arrows.map(({ text }) => text)];
  for (const [at, label] of (hide ?? []).entries()) {
    if (!labels.includes(label)) {
      return `.hide[${at}] names neither a box nor a text on an arrow, ${quoted(label)}.`;
    }
    const first = hide?.indexOf(label) ?? at;
    if (first < at) return `.hide[${at}] repeats hide[${first}], ${quoted(label)}.`;
  }
  return undefined;
}

/** FEED-20: a diagram fits on a card. */
function checkSize(diagram: DiagramContent): string | undefined {
  const { type, boxes, arrows } = diagram;
  if (type === "sequence") {
    if (boxes.length > MAX_SIDES) {
      return `: ${boxes.length} sides stand next to each other. At most ${MAX_SIDES} fit on a card.`;
    }
    if (arrows.length > MAX_MESSAGES) {
      return `: a sequence has at most ${MAX_MESSAGES} arrows, this one has ${arrows.length}. Split it into two diagrams.`;
    }
    return undefined;
  }
  const { rows, beside } = flowRows(diagram);
  const wide = rows.find((row) => row.length > MAX_IN_ROW);
  if (wide) {
    return `: ${wide.length} boxes stand next to each other (${wide.join(", ")}). At most ${MAX_IN_ROW} fit on a card.`;
  }
  if (rows.length > MAX_ROWS) {
    return `: ${rows.length} rows of boxes stand below each other. At most ${MAX_ROWS} fit on a card. Split it into two diagrams.`;
  }
  if (beside.size > MAX_BESIDE) {
    const named = [...beside].map((at) => `${arrows[at]?.from} to ${arrows[at]?.to}`).join(", ");
    return `: ${beside.size} arrows go back or skip a row (${named}). At most ${MAX_BESIDE} fit on a card.`;
  }
  return undefined;
}

/** FEED-19 and FEED-21: enough labels to ask for, and each has one right place. */
function checkAsked(diagram: DiagramContent): string | undefined {
  const { type, boxes, arrows } = diagram;
  const asked = askedLabels(diagram);
  const labels = [...boxes, ...arrows.map(({ text }) => text)];
  for (const label of asked) {
    if (labels.filter((other) => other === label).length > 1) {
      return `: ${quoted(label)} stands in the diagram more than once, so it can't be asked for. Name other labels in hide.`;
    }
  }
  if (asked.length < MIN_ASKED) {
    return `: the exercise asks for ${asked.length} labels. It needs at least ${MIN_ASKED}.`;
  }
  // In a sequence, the order tells the places apart.
  const alike = type === "flow" ? sameLook(diagram, new Set(asked)) : undefined;
  if (!alike) return undefined;
  return `: nobody can tell where ${alike.slice(0, -1).join(", ")} and ${alike.at(-1)} belong. Leave them out of hide, or give their arrows texts.`;
}

/**
 * The first labels asked for whose places look the same (FEED-21). Boxes
 * start with what they show and are told apart by their arrows, again and
 * again until no arrow tells two more apart.
 */
function sameLook(
  { boxes, arrows }: DiagramContent,
  asked: ReadonlySet<string>,
): string[] | undefined {
  const show = (label: string | undefined) =>
    label === undefined ? "" : asked.has(label) ? "?" : `=${label}`;
  let looks = new Map(boxes.map((box) => [box, show(box)]));
  const groups = () => new Set(looks.values()).size;
  for (let before = 0; before < groups(); ) {
    before = groups();
    const next = new Map(
      boxes.map((box) => {
        const around = arrows.flatMap(({ from, to, text }) => {
          if (from === box) return [JSON.stringify(["to", show(text), looks.get(to)])];
          return to === box ? [JSON.stringify(["from", show(text), looks.get(from)])] : [];
        });
        return [box, JSON.stringify([looks.get(box), ...around.sort()])];
      }),
    );
    // Short names again, or they would grow with every round.
    const names = [...new Set(next.values())];
    looks = new Map([...next].map(([box, look]) => [box, String(names.indexOf(look))]));
  }
  const places = new Map<string, string[]>();
  const add = (look: string, label: string) =>
    places.set(look, [...(places.get(look) ?? []), label]);
  for (const box of boxes) if (asked.has(box)) add(`box ${looks.get(box)}`, box);
  for (const { from, to, text } of arrows) {
    if (text !== undefined && asked.has(text)) {
      add(`arrow ${looks.get(from)} ${looks.get(to)}`, text);
    }
  }
  return [...places.values()].find((labels) => labels.length > 1);
}
