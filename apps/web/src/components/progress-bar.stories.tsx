import { ProgressBar } from "./progress-bar";

export default { title: "Components / Progress bar" };

/** A lesson's steps, some done (CRS-7). */
export const Partly = () => (
  <div className="max-w-md">
    <ProgressBar done={3} total={8} label="Steps done" valueText="3 of 8 steps" />
  </div>
);

/** At the start, and with a missed exercise added at the end (CRS-8). */
export const States = () => (
  <div className="grid max-w-md gap-6">
    <ProgressBar done={0} total={5} label="Steps done" valueText="0 of 5 steps" />
    <ProgressBar done={6} total={7} label="Steps done" valueText="6 of 7 steps" />
  </div>
);
