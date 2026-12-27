import type { Interval, Rating } from "@notablia/scheduler";
import { type RefObject, useId } from "react";
import { Answered, AnswerForm } from "@/components/answer-form";
import { NoteFace, type NoteFaceProps } from "@/components/flip-card";
import { Notice } from "@/components/notice";
import { RatingButtons } from "@/components/rating-buttons";
import { messages } from "@/messages/en";

export type AnswerCardProps = Omit<NoteFaceProps, "revealed" | "promptId"> & {
  /** How the answer went and when the card comes back; null while it is asked, or rated by the user. */
  outcome: { right: boolean; comesBack: Interval } | null;
  /** An answer that differs from the right one, which the user rates (EX-8); null otherwise. */
  typed: string | null;
  intervals: Record<Rating, Interval>;
  /** The answer is being stored. */
  busy: boolean;
  /** A note at the end of the card, such as that the answer couldn't be stored (DEV-15). */
  notice?: string | null;
  onCheck: (typed: string) => void;
  onGiveUp: () => void;
  onRate: (rating: Rating) => void;
  onContinue: () => void;
  /** The text field, which takes focus for each card. */
  fieldRef: RefObject<HTMLInputElement | null>;
  /** **Good**, which takes focus when the user rates the answer. */
  goodRef: RefObject<HTMLButtonElement | null>;
  /** **Continue**, which takes focus once notablia has rated it. */
  continueRef: RefObject<HTMLButtonElement | null>;
};

/**
 * A command to type from what it does, or a concept to name from its
 * explanation (EX-5 to EX-8), built on `AnswerForm`. A right answer ends with
 * **Continue**, and so does **I don't know**. One that differs shows next to
 * the right one with the four ratings, since there can be more right answers
 * than the author knew.
 */
export function AnswerCard({
  outcome,
  typed,
  intervals,
  busy,
  notice = null,
  onCheck,
  onGiveUp,
  onRate,
  onContinue,
  fieldRef,
  goodRef,
  continueRef,
  ...face
}: AnswerCardProps) {
  const m = messages.note;
  const id = useId();
  const code = face.content.kind === "command";
  let answered = null;
  if (outcome) {
    answered = (
      <Answered comesBack={outcome.comesBack} onContinue={onContinue} continueRef={continueRef} />
    );
  } else if (typed !== null) {
    answered = (
      <RatingButtons intervals={intervals} onRate={onRate} disabled={busy} goodRef={goodRef} />
    );
  }
  return (
    <AnswerForm
      label={code ? m.typeTheCommand : m.whatIsItCalled}
      code={code}
      describedBy={id}
      busy={busy}
      onCheck={(answer) => {
        onCheck(answer);
        return true;
      }}
      onGiveUp={onGiveUp}
      fieldRef={fieldRef}
      note={() => notice && <Notice>{notice}</Notice>}
      answered={answered}
    >
      <NoteFace
        {...face}
        naming
        revealed={answered !== null}
        right={outcome?.right ?? false}
        typed={typed}
        promptId={id}
      />
    </AnswerForm>
  );
}
