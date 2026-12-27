import type { Feedback } from "@notablia/scheduler";
import type { Ref } from "react";
import { Key } from "@/components/key";
import { Button } from "@/components/ui/button";
import { messages } from "@/messages/en";

/** The choices in order: the keys 1 to 3 (RES-6). */
export const FEEDBACK: readonly Feedback[] = ["less", "fine", "more"];

type FeedbackButtonsProps = {
  onFeedback: (feedback: Feedback) => void;
  disabled?: boolean;
  /** The **Fine** button, which takes focus when a quote shows. */
  fineRef?: Ref<HTMLButtonElement>;
  /** The ID of what screen readers read with **Fine**, such as how a question went (QUO-7). */
  describedBy?: string | undefined;
};

/**
 * Less often, Fine and More often under a quote, with the question they
 * answer (RES-6). The keys 1 to 3 do the same (`Session`).
 */
export function FeedbackButtons({
  onFeedback,
  disabled = false,
  fineRef,
  describedBy,
}: FeedbackButtonsProps) {
  const m = messages.session;
  return (
    <fieldset className="grid gap-2">
      <legend className="mb-2 text-sm text-muted">{m.feedbackQuestion}</legend>
      <div className="grid grid-cols-3 gap-2">
        {FEEDBACK.map((feedback, index) => (
          <Button
            key={feedback}
            ref={feedback === "fine" ? fineRef : undefined}
            aria-keyshortcuts={String(index + 1)}
            aria-describedby={feedback === "fine" ? describedBy : undefined}
            className="px-1 leading-tight lg:min-h-16 lg:justify-between lg:px-4"
            disabled={disabled}
            // The second click of a double one was meant for the question before (QUO-5).
            onClick={(event) => {
              if (event.detail <= 1) onFeedback(feedback);
            }}
          >
            {m.feedback[feedback]}
            <span className="hidden lg:inline-flex">
              <Key>{String(index + 1)}</Key>
            </span>
          </Button>
        ))}
      </div>
    </fieldset>
  );
}
