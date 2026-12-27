import { ProgressFigures } from "./progress-figures";
import { firstDays, months, nothingDue, returning } from "./statistics.sample";

export default { title: "Components / Progress figures" };

const states = { known: 478, learning: 126, notStarted: 792 };

/** After a few months of learning. */
export const AfterMonths = () => <ProgressFigures statistics={months} states={states} />;

/** The first three days with one course: not enough reviews for a share yet (STAT-6). */
export const FirstDays = () => (
  <ProgressFigures statistics={firstDays} states={{ known: 0, learning: 7, notStarted: 6 }} />
);

/** Every source is paused. */
export const NothingDue = () => <ProgressFigures statistics={nothingDue} states={states} />;

/** No card in the last 30 days, and only quotes left. */
export const Returning = () => <ProgressFigures statistics={returning} states={null} />;
