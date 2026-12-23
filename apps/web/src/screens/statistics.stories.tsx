import { Navigation } from "@/components/navigation";
import type { StatisticsData } from "@/lib/statistics";
import { Statistics } from "./statistics";
import { firstDays, months, nothingDue, returning } from "./statistics.sample";

export default { title: "Screens / Statistics" };

const noop = () => {};

const Story = ({ statistics }: { statistics: StatisticsData | null }) => (
  <Navigation current="statistics" onSelect={noop}>
    <Statistics statistics={statistics} />
  </Navigation>
);

/** After a few months (STAT-2). */
export const AfterMonths = () => <Story statistics={months} />;

/** In the first days: too few cards came back for a share, and no quotes yet (STAT-6, STAT-12). */
export const FirstDays = () => <Story statistics={firstDays} />;

/** Every source is paused, so nothing is in the forecast (STAT-9). */
export const NothingDue = () => <Story statistics={nothingDue} />;

/** Back after more than 30 days without a card (STAT-7). */
export const Returning = () => <Story statistics={returning} />;

/** Before the first session (STAT-2). */
export const Empty = () => <Story statistics={null} />;
