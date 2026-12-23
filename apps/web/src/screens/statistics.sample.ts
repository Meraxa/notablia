import type { DayCount } from "@notablia/scheduler";
import type { StatisticsData } from "@/lib/statistics";

// Sample statistics for the stories and tests of the Statistics screen, as of 23 December 2026.

const DAY = 24 * 60 * 60_000;

function days(first: string, counts: readonly number[]): DayCount[] {
  return counts.map((count, index) => ({
    day: new Date(Date.parse(first) + index * DAY).toISOString().slice(0, 10),
    count,
  }));
}

const none = (length: number) => new Array<number>(length).fill(0);

/** After a few months of learning. */
export const months: StatisticsData = {
  recalls: { total: 212, remembered: 193 },
  history: days(
    "2026-11-24",
    [
      22, 31, 0, 18, 27, 35, 29, 24, 40, 33, 0, 21, 26, 30, 38, 44, 29, 31, 0, 36, 52, 41, 33, 28,
      0, 37, 34, 29, 31, 34,
    ],
  ),
  forecast: days("2026-12-24", [21, 18, 24, 11, 30, 16, 21, 14, 19, 12, 22, 9, 17, 15]),
  sources: [
    { feedId: "f1", title: "How notablia works", known: 13, learning: 0, notStarted: 0 },
    { feedId: "f2", title: "Hokusai", known: 6, learning: 11, notStarted: 9 },
    { feedId: "f3", title: "Learning science basics", known: 9, learning: 12, notStarted: 0 },
  ],
  quotes: { cameBack: 74, more: 9, less: 5 },
};

/** The first three days with one course. */
export const firstDays: StatisticsData = {
  recalls: { total: 7, remembered: 6 },
  history: days("2026-11-24", [...none(27), 12, 18, 16]),
  forecast: days("2026-12-24", [6, 3, 0, 4, 2, 0, 0, 1, 0, 0, 3, 0, 0, 0]),
  sources: [{ feedId: "f1", title: "How notablia works", known: 0, learning: 7, notStarted: 6 }],
  quotes: null,
};

/** Every source is paused. */
export const nothingDue: StatisticsData = { ...months, forecast: days("2026-12-24", none(14)) };

/** No card in the last 30 days: what is due waits on Today. */
export const returning: StatisticsData = {
  ...nothingDue,
  recalls: { total: 0, remembered: 0 },
  history: days("2026-11-24", none(30)),
  quotes: null,
};
