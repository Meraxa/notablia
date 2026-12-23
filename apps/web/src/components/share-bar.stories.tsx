import { ShareBar } from "./share-bar";

export default { title: "Components / Share bar" };

const states = (known: number, learning: number, notStarted: number) =>
  [
    { value: known, text: `${known} known` },
    { value: learning, text: `${learning} learning` },
    { value: notStarted, text: `${notStarted} not started` },
  ] as const;

/** All three parts (STAT-11). */
export const ThreeParts = () => (
  <div className="max-w-sm">
    <ShareBar parts={states(6, 11, 9)} />
  </div>
);

/** One part only, two parts, and a very small part next to large ones. */
export const States = () => (
  <div className="grid max-w-sm gap-6">
    <ShareBar parts={states(13, 0, 0)} />
    <ShareBar parts={states(0, 12, 9)} />
    <ShareBar parts={states(1, 1204, 3048)} />
  </div>
);
