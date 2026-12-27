import type { RefObject } from "react";
import { Button } from "@/components/ui/button";

/**
 * Entries to choose from, one below the other (EX-10, EX-11), named by the
 * question they answer. After a wrong choice they are off: the right one has
 * a green border, the chosen one a red one, and both stay readable.
 */
export function Choices({
  labelledBy,
  describedBy,
  choices,
  right,
  wrong,
  disabled = false,
  onChoose,
  firstRef,
}: {
  /** The ID of the question. */
  labelledBy: string;
  /** The ID of what screen readers read with it, such as the title of a new card. */
  describedBy?: string | undefined;
  choices: readonly string[];
  /** The right choice, shown after a wrong one. */
  right?: string | undefined;
  /** The wrong choice. */
  wrong?: string | undefined;
  disabled?: boolean;
  onChoose: (choice: string) => void;
  /** The first choice, which takes focus for each question. */
  firstRef: RefObject<HTMLButtonElement | null>;
}) {
  const look = (choice: string) => {
    if (choice === right)
      return "border-success text-success hover:bg-surface-raised disabled:opacity-100";
    if (choice === wrong)
      return "border-danger text-danger hover:bg-surface-raised disabled:opacity-100";
    return "";
  };
  return (
    <fieldset
      aria-labelledby={labelledBy}
      aria-describedby={describedBy}
      className="grid min-w-0 gap-2"
    >
      {choices.map((choice, index) => (
        <Button
          key={choice}
          ref={index === 0 ? firstRef : undefined}
          disabled={disabled}
          className={`h-auto justify-start py-2 text-left font-content font-normal wrap-anywhere ${look(choice)}`}
          // The second click of a double one would answer the next question.
          onClick={(event) => {
            if (event.detail <= 1) onChoose(choice);
          }}
        >
          {choice}
        </Button>
      ))}
    </fieldset>
  );
}
