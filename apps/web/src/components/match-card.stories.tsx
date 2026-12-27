import { type ComponentProps, useRef } from "react";
import { useClicks } from "./clicks.sample";
import { MatchCard } from "./match-card";
import { COMPARISON, LIST } from "./note-content.sample";

export default { title: "Components / Match card" };

/** Places 1 to 5. */
const FIRST_HALF = { part: 1, parts: 2, places: [0, 1, 2, 3, 4], drawn: [3, 0, 4, 2, 1] };

const comparison = {
  source: "Domain-driven design",
  ...COMPARISON,
  url: null,
  asked: { part: 1, parts: 1, places: [0, 1, 2, 3, 4, 5], drawn: [1, 0, 3, 4, 5, 2] },
};

const noop = () => {};

function Story(props: Partial<ComponentProps<typeof MatchCard>>) {
  const choice = useRef<HTMLButtonElement>(null);
  const next = useRef<HTMLButtonElement>(null);
  return (
    <div className="grid max-w-xl gap-6">
      <MatchCard
        source="Security"
        {...LIST}
        url="https://owasp.org/Top10/"
        asked={FIRST_HALF}
        outcome={null}
        busy={false}
        onAnswered={noop}
        onContinue={noop}
        choiceRef={choice}
        continueRef={next}
        {...props}
      />
    </div>
  );
}

/** A detail, and the entries it can belong to (EX-11). */
export const Detail = () => <Story />;

/** A statement, and the sides it can be true for. */
export const Statement = () => <Story {...comparison} />;

/** After a wrong choice: what was right, until Continue (EX-11). */
export const NotQuite = () => (
  <div {...useClicks(["Injection"])}>
    <Story />
  </div>
);

/** One mistake in a list, rated Hard (EX-12). */
export const OneMistake = () => (
  <Story outcome={{ mistakes: new Set([3]), comesBack: { amount: 2, unit: "d" } }} />
);

/** Several mistakes in a comparison, rated Again. */
export const SeveralMistakes = () => (
  <Story
    {...comparison}
    outcome={{ mistakes: new Set([0, 3]), comesBack: { amount: 10, unit: "min" } }}
  />
);

/** A comparison without a mistake. */
export const Right = () => (
  <Story {...comparison} outcome={{ mistakes: new Set(), comesBack: { amount: 4, unit: "d" } }} />
);
