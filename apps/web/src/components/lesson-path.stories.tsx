import { LessonPath, type PathLesson } from "./lesson-path";

export default { title: "Components / Lesson path" };

const noop = () => {};

const TITLES: [string, string][] = [
  ["A boy from Edo", "Life"],
  ["Learning to carve", "Life"],
  ["The Great Wave", "Works"],
  ["Thirty-six views", "Works"],
  ["How a print is made", "Technique"],
  ["Blue from Berlin", "Technique"],
  ["Sketches for everyone", "Works"],
  ["Old man, mad about painting", "Life"],
];

const lessons = (finished: number, updated = 0): PathLesson[] =>
  TITLES.map(([title, unit], index) => ({
    itemId: title,
    number: index + 1,
    title,
    unit,
    state:
      index < finished
        ? index + 1 === updated
          ? "updated"
          : "finished"
        : index === finished
          ? "next"
          : "locked",
  }));

/** Two finished, the third is next: the row starts with the lesson before it (HOME-11). */
export const Default = () => (
  <LessonPath course="hokusai" lessons={lessons(2)} finished={2} paused={false} onOpen={noop} />
);

/** Further on, with an updated lesson (CRS-12). */
export const FurtherOn = () => (
  <LessonPath course="hokusai" lessons={lessons(6, 5)} finished={6} paused={false} onOpen={noop} />
);

export const Finished = () => (
  <LessonPath course="hokusai" lessons={lessons(8)} finished={8} paused={false} onOpen={noop} />
);

/** Paused: the next lesson can't be started (CRS-19). */
export const Paused = () => (
  <LessonPath course="hokusai" lessons={lessons(2)} finished={2} paused onOpen={noop} />
);
