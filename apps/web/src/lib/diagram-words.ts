// A diagram in words, for screen readers (docs/architecture/diagrams.md, DIA-6 and DIA-12).
import type { DiagramShown } from "@/kinds/diagram";
import { messages } from "@/messages/en";

/**
 * How a label shows in the exercise: `hidden`, the place that is `marked`,
 * `found` once it shows what was right, or `missed` at the end (DIA-8 to DIA-11).
 */
export type LabelLook = "hidden" | "marked" | "found" | "missed";
export type LabelLooks = ReadonlyMap<string, LabelLook>;

export const NO_LOOKS: LabelLooks = new Map();
/** Whether its place shows nothing of the label. */
export const isEmpty = (look: LabelLook | undefined) => look === "hidden" || look === "marked";

/** What a label is called in words: its text, its place while it is empty, or that it went wrong (DIA-12). */
function nameIn(diagram: DiagramShown, looks: LabelLooks) {
  const m = messages.diagram;
  return (label: string) =>
    isEmpty(looks.get(label)) ? m.place(diagram.asked.indexOf(label) + 1) : label;
}

/** The diagram's arrows in words, for screen readers (DIA-6, DIA-12). */
export function arrowsInWords(
  diagram: DiagramShown,
  looks: LabelLooks = NO_LOOKS,
): { number: number; words: string }[] {
  const m = messages.diagram;
  const nameOf = nameIn(diagram, looks);
  const said = new Set<string>();
  // "Wrong" follows the first time a label is named.
  const name = (label: string) => {
    if (looks.get(label) !== "missed" || said.has(label)) return nameOf(label);
    said.add(label);
    return m.wrong(label);
  };
  return diagram.arrows.map(({ number, from, to, text }) => ({
    number,
    words: m.arrow(name(from), name(to), text === null ? null : name(text)),
  }));
}

/**
 * The question for the empty place of `label` (DIA-12): its number, and the
 * arrows that lead to it and from it, or where the arrow is that it stands on.
 */
export function questionFor(diagram: DiagramShown, looks: LabelLooks, label: string): string {
  const m = messages.diagram;
  const nameOf = nameIn(diagram, looks);
  const around = diagram.arrows.flatMap(({ number, from, to, text }) => {
    if (text === label) return [m.onArrow(number, nameOf(from), nameOf(to))];
    if (from !== label && to !== label) return [];
    return [m.arrow(nameOf(from), nameOf(to), text === null ? null : nameOf(text))];
  });
  return m.question(nameOf(label), around);
}
