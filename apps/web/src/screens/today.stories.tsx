import { Navigation } from "@/components/navigation";
import type { StartData, StartSource } from "@/lib/start";
import { Today } from "./today";

export default { title: "Screens / Today" };

const noop = () => {};
const sample: StartSource = {
  feedId: "f1",
  title: "How notablia works",
  itemCount: 15,
  url: "https://docs.notablia.dev/feeds/how-notablia-works/learn.json",
  author: "notablia",
  homepage: null,
  description: null,
  license: null,
  credits: null,
  policyCounts: { memorize: 15 },
  autoUpdate: false,
  pausedUntil: null,
  paused: false,
  lastUpdate: null,
  failure: null,
  update: null,
};

// As in the app, Today sits in the navigation.
function story(
  data: Omit<StartData, "allPaused" | "updates" | "courses"> & {
    allPaused?: boolean;
    updates?: string[];
    courses?: StartData["courses"];
  },
) {
  return () => (
    <Navigation current="today" onSelect={noop}>
      <Today
        data={{ allPaused: false, updates: [], courses: [], ...data }}
        onAddSource={noop}
        onLearn={noop}
        onReview={noop}
        onLater={noop}
      />
    </Navigation>
  );
}

/** Right after the first sign-in (SRC-10). */
export const Empty = story({ sources: [], due: 0, newToday: 0, quotes: null, next: null });

/** The first day with the sample feed: new items and quotes (SCH-8). */
export const FirstDay = story({ sources: [sample], due: 0, newToday: 10, quotes: 3, next: null });

/** A later day (SCH-8). */
export const LaterDay = story({ sources: [sample], due: 12, newToday: 10, quotes: 3, next: null });

/** Sources without quotes: no quote count. */
export const NoQuotes = story({
  sources: [sample],
  due: 4,
  newToday: 10,
  quotes: null,
  next: null,
});

/** Only one quote left. */
export const OneQuote = story({ sources: [sample], due: 0, newToday: 0, quotes: 1, next: null });

/** Everything done for today (SCH-8). */
export const NothingLeft = story({
  sources: [sample],
  due: 0,
  newToday: 0,
  quotes: 0,
  next: { when: "tomorrow" },
});

/** A learning card comes back later today. */
export const NothingLeftSoon = story({
  sources: [sample],
  due: 0,
  newToday: 0,
  quotes: 0,
  next: { when: "today", in: { amount: 10, unit: "min" } },
});

/** Every source is paused (SRC-26). */
export const AllPaused = story({
  sources: [{ ...sample, paused: true, pausedUntil: new Date("2026-12-19T10:00:00Z") }],
  due: 0,
  newToday: 0,
  quotes: 0,
  next: null,
  allPaused: true,
});

/** Two sources have updates: the line below the Learn card (UPD-19). */
export const Updates = story({
  sources: [sample],
  due: 12,
  newToday: 10,
  quotes: 3,
  next: null,
  updates: ["How notablia works", "Security notes"],
});

/** One source has an update, and nothing is left today. */
export const OneUpdate = story({
  sources: [sample],
  due: 0,
  newToday: 0,
  quotes: 0,
  next: { when: "tomorrow" },
  updates: ["How notablia works"],
});
