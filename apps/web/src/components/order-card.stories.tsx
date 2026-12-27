import { type ComponentProps, useRef } from "react";
import { useClicks } from "./clicks.sample";
import { LIST } from "./note-content.sample";
import { OrderCard } from "./order-card";

export default { title: "Components / Order card" };

/** Places 6 to 10. */
const SECOND_HALF = { part: 2, parts: 2, places: [5, 6, 7, 8, 9], drawn: [7, 5, 9, 6, 8] };

const noop = () => {};

function Story(props: Partial<ComponentProps<typeof OrderCard>>) {
  const choice = useRef<HTMLButtonElement>(null);
  const next = useRef<HTMLButtonElement>(null);
  return (
    <div className="grid max-w-xl gap-6">
      <OrderCard
        source="Security"
        {...LIST}
        url="https://owasp.org/Top10/"
        asked={SECOND_HALF}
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

/** Nothing has its place yet (EX-10). */
export const Asking = () => <Story />;

/** Two entries have their place, and something else comes before the last choice. */
export const NotYet = () => (
  <div
    {...useClicks([
      "Insecure Design",
      "Authentication Failures",
      "Mishandling of Exceptional Conditions",
    ])}
  >
    <Story />
  </div>
);

/** A list that is asked all at once, without details. */
export const Short = () => (
  <Story
    source="Databases"
    headline="The phases of a query"
    content={{
      kind: "list",
      ordered: true,
      entries: ["Parse", "Plan", "Execute"].map((text) => ({ text, detail: null })),
      note: null,
    }}
    url={null}
    asked={{ part: 1, parts: 1, places: [0, 1, 2], drawn: [2, 0, 1] }}
  />
);

/** No mistakes, rated Good (EX-12). */
export const Right = () => (
  <Story outcome={{ mistakes: new Set(), comesBack: { amount: 4, unit: "d" } }} />
);

/** One mistake, marked in the list, rated Hard. */
export const OneMistake = () => (
  <Story outcome={{ mistakes: new Set([6]), comesBack: { amount: 2, unit: "d" } }} />
);

/** The answer couldn't be stored, and the list starts over (DEV-15). */
export const Unsaved = () => (
  <Story notice="Your answer couldn't be saved. Free up some storage, then answer again." />
);
