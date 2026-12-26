import { LessonsCard, type LessonsCardLesson } from "./lessons-card";

export default { title: "Components / Lessons card" };

const noop = () => {};

const TITLES: [string, string | null][] = [
  ["What notablia is for", "Getting started"],
  ["Sources and feeds", "Getting started"],
  ["Sessions and ratings", "Learning"],
  ["Quotes come back", "Learning"],
];

function lessons(finished: number, updated: number[] = []): LessonsCardLesson[] {
  return TITLES.map(([title, unit], index) => ({
    itemId: `lesson-${index + 1}`,
    number: index + 1,
    title,
    unit,
    state:
      index < finished
        ? updated.includes(index + 1)
          ? "updated"
          : "finished"
        : index === finished
          ? "next"
          : "locked",
  }));
}

/** A course not started yet: Start, the first lesson next (CRS-2, CRS-17). */
export const NotStarted = () => (
  <div className="max-w-md">
    <LessonsCard lessons={lessons(0)} finished={0} paused={false} onOpen={noop} />
  </div>
);

/** Halfway, with an updated lesson (CRS-12). */
export const Halfway = () => (
  <div className="max-w-md">
    <LessonsCard lessons={lessons(2, [1])} finished={2} paused={false} onOpen={noop} />
  </div>
);

/** A paused course: the next lesson can't be started (CRS-19). */
export const Paused = () => (
  <div className="max-w-md">
    <LessonsCard lessons={lessons(1)} finished={1} paused onOpen={noop} />
  </div>
);

/** Every lesson finished. */
export const Finished = () => (
  <div className="max-w-md">
    <LessonsCard lessons={lessons(4)} finished={4} paused={false} onOpen={noop} />
  </div>
);
