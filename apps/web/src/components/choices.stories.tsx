import { useRef } from "react";
import { Choices } from "./choices";
import { Text } from "./text";

export default { title: "Components / Choices" };

const ENTRIES = [
  "Injection",
  "Cryptographic Failures",
  "A choice with a long text that wraps on a phone instead of being cut off",
];

function Story({ wrong }: { wrong?: string }) {
  const first = useRef<HTMLButtonElement>(null);
  return (
    <div className="grid max-w-lg gap-3">
      <div id="question">
        <Text>Which one is this?</Text>
      </div>
      <Choices
        labelledBy="question"
        choices={ENTRIES}
        right={wrong && "Cryptographic Failures"}
        wrong={wrong}
        disabled={wrong !== undefined}
        onChoose={() => {}}
        firstRef={first}
      />
    </div>
  );
}

/** Entries to choose from. */
export const Asking = () => <Story />;

/** After a wrong choice: the right one and the chosen one stay readable (EX-11). */
export const Wrong = () => <Story wrong="Injection" />;
