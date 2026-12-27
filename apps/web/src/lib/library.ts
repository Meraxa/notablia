// The sources as **Library** shows them (docs/architecture/home.md, HOME-13, HOME-14).

/** What a source mostly is (HOME-14). */
export type SourceSort = "course" | "vocabulary" | "notes" | "quotes";

export const SOURCE_SORTS: readonly SourceSort[] = ["course", "vocabulary", "notes", "quotes"];

/** A source's sort from how many items it has of each kind: a course, or what most of them are. */
export function sortOf(kinds: Readonly<Record<string, number>>): SourceSort {
  if (kinds.lesson) return "course";
  const { vocab = 0, quote = 0 } = kinds;
  const others = Object.values(kinds).reduce((sum, count) => sum + count, 0) - vocab - quote;
  if (vocab > others && vocab >= quote) return "vocabulary";
  return quote > others ? "quotes" : "notes";
}

/** How many of the skills belong to each source: a skill's ID starts with its feed's (KIND-7). */
export function countBySource(skillIds: Iterable<string>): Map<string, number> {
  const counts = new Map<string, number>();
  for (const skillId of skillIds) {
    const feedId = skillId.slice(0, skillId.indexOf("/"));
    counts.set(feedId, (counts.get(feedId) ?? 0) + 1);
  }
  return counts;
}
