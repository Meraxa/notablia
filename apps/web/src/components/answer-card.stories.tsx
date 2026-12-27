import { type ComponentProps, useRef } from "react";
import type { NoteShown } from "@/kinds";
import { AnswerCard } from "./answer-card";
import { COMMAND } from "./note-content.sample";

export default { title: "Components / Answer card" };

const noop = () => {};

function Story(props: Partial<ComponentProps<typeof AnswerCard>>) {
  const field = useRef<HTMLInputElement>(null);
  const good = useRef<HTMLButtonElement>(null);
  const next = useRef<HTMLButtonElement>(null);
  return (
    <div className="grid max-w-xl gap-6">
      <AnswerCard
        source="git"
        {...COMMAND}
        url={null}
        outcome={null}
        typed={null}
        intervals={{
          1: { amount: 1, unit: "min" },
          2: { amount: 2, unit: "d" },
          3: { amount: 4, unit: "d" },
          4: { amount: 9, unit: "d" },
        }}
        busy={false}
        onCheck={noop}
        onGiveUp={noop}
        onRate={noop}
        onContinue={noop}
        fieldRef={field}
        goodRef={good}
        continueRef={next}
        {...props}
      />
    </div>
  );
}

const xss: { source: string; headline: string; content: NoteShown } = {
  source: "Security",
  headline: "Cross-site scripting",
  content: {
    kind: "concept",
    body: "With **cross-site scripting** (XSS), an attacker's script runs in someone else's browser, on a page they trust. See [Cross-site scripting](https://owasp.org/www-community/attacks/xss/).",
    image: null,
    accept: ["XSS"],
  },
};

/** What the command should do, with an empty field: Check waits for an answer (EX-5). */
export const Command = () => <Story />;

/** Right, rated Good (EX-8). */
export const CommandRight = () => (
  <Story outcome={{ right: true, comesBack: { amount: 4, unit: "d" } }} />
);

/** Another command than the right one: the user compares and rates (EX-8). */
export const CommandDiffers = () => <Story typed="git reset HEAD~1" />;

/** After **I don't know**, rated Again (EX-8). */
export const CommandNotKnown = () => (
  <Story outcome={{ right: false, comesBack: { amount: 10, unit: "min" } }} />
);

/** A concept to name: its explanation without its names and links (EX-5). */
export const Concept = () => <Story {...xss} />;

/** The concept, named right. */
export const ConceptRight = () => (
  <Story {...xss} outcome={{ right: true, comesBack: { amount: 4, unit: "d" } }} />
);

/** Another name than the ones the source knows. */
export const ConceptDiffers = () => <Story {...xss} typed="Script injection" />;

/** While the rating is being stored. */
export const Storing = () => <Story busy />;

/** The answer couldn't be stored, and is asked for again (DEV-15). */
export const Unsaved = () => (
  <Story notice="Your answer couldn't be saved. Free up some storage, then answer again." />
);
