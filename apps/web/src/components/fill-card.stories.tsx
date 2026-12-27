import { type ComponentProps, useRef } from "react";
import { useClicks } from "./clicks.sample";
import { FillCard } from "./fill-card";
import { FLOW, HANDSHAKE, HIGHEST_FLOW, LONG_EXCHANGE, WIDEST_FLOW } from "./note-content.sample";

export default { title: "Components / Fill card" };

const noop = () => {};

function Story(props: Partial<ComponentProps<typeof FillCard>>) {
  const choice = useRef<HTMLButtonElement>(null);
  const next = useRef<HTMLButtonElement>(null);
  return (
    <div className="grid max-w-xl gap-6">
      <FillCard
        source="Technical notes"
        {...FLOW}
        url="https://example.com"
        asked={{ part: 1, parts: 1, places: [0, 1, 2], drawn: [1, 0, 2] }}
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

/** Three empty places, one of them marked (DIA-8, DIA-9). */
export const Flow = () => <Story />;

/** After a right choice, the next place is marked and its label is gone (DIA-9). */
export const OnePlaced = () => (
  <div {...useClicks(["Reverse proxy"])}>
    <Story />
  </div>
);

/** After a wrong choice: what was right, until Continue (DIA-10). */
export const NotQuite = () => (
  <div {...useClicks(["Database"])}>
    <Story />
  </div>
);

/** The texts of an exchange. */
export const Exchange = () => (
  <Story {...HANDSHAKE} asked={{ part: 1, parts: 1, places: [0, 1, 2], drawn: [2, 0, 1] }} />
);

/** A part of a long one: the other labels show (DIA-7). */
export const Part = () => (
  <Story
    {...LONG_EXCHANGE}
    asked={{ part: 2, parts: 2, places: [4, 5, 6, 7], drawn: [5, 4, 7, 6] }}
  />
);

export const Widest = () => (
  <Story
    {...WIDEST_FLOW}
    asked={{ part: 1, parts: 1, places: [0, 1, 2, 3], drawn: [2, 0, 1, 3] }}
  />
);

/** Higher than most windows: the question stays in view while it scrolls (DIA-13). */
export const Highest = () => (
  <Story
    {...HIGHEST_FLOW}
    asked={{ part: 1, parts: 1, places: [0, 1, 2, 3], drawn: [3, 0, 1, 2] }}
  />
);

/** One mistake, rated Hard, with its place marked and the note (DIA-11). */
export const OneMistake = () => (
  <Story outcome={{ mistakes: new Set([1]), comesBack: { amount: 2, unit: "d" } }} />
);

export const Right = () => (
  <Story outcome={{ mistakes: new Set(), comesBack: { amount: 4, unit: "d" } }} />
);
