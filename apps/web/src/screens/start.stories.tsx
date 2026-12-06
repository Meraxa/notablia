import type { StartData } from "@/lib/start";
import { Start } from "./start";

export default { title: "Screens / Start" };

const noop = () => {};
const sample = { feedId: "f1", title: "How notablia works", itemCount: 12 };
const security = { feedId: "f2", title: "Security notes", itemCount: 48 };

function story(data: StartData) {
  return () => (
    <Start data={data} onAccount={noop} onAddSample={noop} onAddSource={noop} onLearn={noop} />
  );
}

/** Right after the first sign-in (SRC-10). */
export const Empty = story({ sources: [], due: 0, newToday: 0, next: null });

/** The first day: only new items (SCH-8). */
export const FirstDay = story({ sources: [sample], due: 0, newToday: 10, next: null });

/** A later day with two sources. */
export const LaterDay = story({ sources: [sample, security], due: 12, newToday: 10, next: null });

/** Everything done for today (SCH-8). */
export const NothingLeft = story({
  sources: [sample],
  due: 0,
  newToday: 0,
  next: { when: "tomorrow" },
});

/** A learning card comes back later today. */
export const NothingLeftSoon = story({
  sources: [sample],
  due: 0,
  newToday: 0,
  next: { when: "today", in: { amount: 10, unit: "min" } },
});
