import { BarChart } from "./bar-chart";

export default { title: "Components / Bar chart" };

const bars = (values: number[]) =>
  values.map((value, index) => ({ name: `Day ${index + 1}: ${value}`, value }));

/** Thirty days, some without a card (STAT-7, STAT-13). */
export const ThirtyDays = () => (
  <div className="max-w-sm">
    <BarChart
      bars={bars([
        22, 31, 0, 18, 27, 35, 29, 24, 40, 33, 0, 21, 26, 30, 38, 44, 29, 31, 0, 36, 52, 41, 33, 28,
        0, 37, 34, 29, 31, 34,
      ])}
      first="24 November"
      last="Today"
    />
  </div>
);

/** Fourteen days (STAT-8), and a busy day next to one with a single card, which still shows. */
export const States = () => (
  <div className="grid max-w-sm gap-6">
    <BarChart
      bars={bars([21, 18, 24, 11, 30, 16, 21, 14, 19, 12, 22, 9, 17, 15])}
      first="Tomorrow"
      last="6 January"
    />
    <BarChart
      bars={bars([0, 0, 0, 1250, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1])}
      first="Tomorrow"
      last="6 January"
    />
  </div>
);
