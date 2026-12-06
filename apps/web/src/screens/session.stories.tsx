import type { Interval, Rating } from "@notablia/scheduler";
import { Session, type SessionCard } from "./session";

export default { title: "Screens / Session" };

const noop = () => {};
const card: SessionCard = {
  source: "How notablia works",
  term: "Spaced repetition",
  body: "Reviewing something **just before you would forget it**, at intervals that grow each time you remember it.",
  url: "https://docs.notablia.dev/guide/getting-started/what-is-notablia/",
};
const intervals: Record<Rating, Interval> = {
  1: { amount: 1, unit: "min" },
  2: { amount: 6, unit: "min" },
  3: { amount: 10, unit: "min" },
  4: { amount: 2, unit: "mo" },
};

// As in the app, the session fills the height of the page.
function story(props: { card?: SessionCard; left?: number; revealed: boolean; rating?: boolean }) {
  return () => (
    <div className="grid min-h-dvh">
      <Session
        step={0}
        card={props.card ?? card}
        intervals={intervals}
        left={props.left ?? 10}
        revealed={props.revealed}
        rating={props.rating ?? false}
        onReveal={noop}
        onRate={noop}
        onEnd={noop}
      />
    </div>
  );
}

/** The first card of a first session (SCH-12). */
export const Front = story({ revealed: false });

/** Turned over, with the ratings and their intervals (SCH-1, SCH-2). */
export const Answer = story({ revealed: true });

/** A longer explanation with a list and a link. */
export const LongAnswer = story({
  revealed: true,
  left: 3,
  card: {
    source: "How notablia works",
    term: "Rating",
    body: "How well you remembered a card:\n\n- **Again**: forgot\n- **Hard**: with effort\n- **Good**: after a moment\n- **Easy**: at once\n\nSee [Answer and rate](https://docs.notablia.dev/guide/learning/answer-and-rate/) for more.",
    url: "https://docs.notablia.dev/guide/learning/answer-and-rate/",
  },
});

/** While the rating is being stored. */
export const Storing = story({ revealed: true, rating: true, left: 1 });
