// Which part of a long item is asked, and in which order (EX-9 to EX-11).
// docs/architecture/exercises.md
import { randomFor } from "./random.ts";
import { wayToPractise } from "./words.ts";

/**
 * How often `way` was drawn for the skill before its rating number `ratings`:
 * whose turn it is among the parts of a long list (EX-9). It follows from the
 * draws alone, so nothing is stored for it.
 */
export function timesDrawn<Way>(
  skillId: string,
  ratings: number,
  ways: readonly [Way, ...Way[]],
  way: Way,
): number {
  let times = 0;
  for (let before = 0; before < ratings; before++) {
    if (wayToPractise(skillId, before, ways) === way) times++;
  }
  return times;
}

/** The items in a random order, which is the same for the same seed. */
export function shuffled<Item>(seed: string, items: readonly Item[]): Item[] {
  return items
    .map((item, index) => ({ item, key: randomFor(`${seed}\n${index}`) }))
    .sort((a, b) => a.key - b.key)
    .map(({ item }) => item);
}
