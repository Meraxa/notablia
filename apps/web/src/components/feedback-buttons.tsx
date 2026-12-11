import type { Feedback } from "@notablia/scheduler";
import type { Ref } from "react";
import { Button } from "@/components/ui/button";
import { messages } from "@/messages/en";

/** The choices in order: the keys 1 to 3 (RES-6). */
export const FEEDBACK: readonly Feedback[] = ["less", "fine", "more"];

type FeedbackButtonsProps = {
  onFeedback: (feedback: Feedback) => void;
  disabled?: boolean;
  /** The **Fine** button, which takes focus when a quote shows. */
  fineRef?: Ref<HTMLButtonElement>;
};

/**
 * Less often, Fine and More often under a quote, with the question they
 * answer (RES-6). The keys 1 to 3 do the same (`Session`).
 */
export function FeedbackButtons({ onFeedback, disabled = false, fineRef }: FeedbackButtonsProps) {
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
            className="px-1 leading-tight"
            disabled={disabled}
            onClick={() => onFeedback(feedback)}
          >
            {m.feedback[feedback]}
          </Button>
        ))}
      </div>
    </fieldset>
  );
}
