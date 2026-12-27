import type { Interval } from "@notablia/scheduler";
import { type ReactNode, type RefObject, useId, useState } from "react";
import { Key } from "@/components/key";
import { LearningCard } from "@/components/learning-card";
import { MainButton } from "@/components/main-button";
import { Text } from "@/components/text";
import { TextField } from "@/components/text-field";
import { Button } from "@/components/ui/button";
import { messages } from "@/messages/en";

/** Below an answer notablia has rated: when the card comes back, and **Continue** (VOC-11). */
export function Answered({
  comesBack,
  onContinue,
  continueRef,
}: {
  comesBack: Interval;
  onContinue: () => void;
  continueRef: RefObject<HTMLButtonElement | null>;
}) {
  const id = useId();
  return (
    <div className="grid gap-2 text-center">
      <div id={id}>
        <Text tone="muted" size="sm">
          {messages.word.comesBack(comesBack)}
        </Text>
      </div>
      <MainButton
        ref={continueRef}
        shortcut={messages.keys.enter}
        aria-describedby={id}
        onClick={onContinue}
      >
        {messages.word.continue}
      </MainButton>
    </div>
  );
}

type AnswerFormProps = {
  /** What the card shows above the field: the question, or once it is answered, the answer. */
  children: ReactNode;
  /** What to type, such as "Type it in English". */
  label: string;
  /** The language of the answer; the user's own without one. */
  lang?: string | undefined;
  /** The answer is a command, in the font for code. */
  code?: boolean;
  /** The ID of what the card asks, which screen readers read with the field. */
  describedBy: string;
  /** What the card says below the field, each try anew. */
  note?: (tries: number) => ReactNode;
  /** What stands below the card once the question is answered; null while it is asked. */
  answered: ReactNode | null;
  /** The answer is being stored. */
  busy: boolean;
  /** Checks the answer; false when the user tries again with an empty field. */
  onCheck: (typed: string) => boolean;
  onGiveUp: () => void;
  /** The text field, which takes focus for each card. */
  fieldRef: RefObject<HTMLInputElement | null>;
};

/**
 * A card with an answer to type (VOC-9, EX-5), built on `LearningCard`: a text field
 * with **I don't know** and **Check**, which the Enter key does too, and then
 * what `answered` holds. The field keeps the keyboard from giving the answer.
 */
export function AnswerForm({
  children,
  label,
  lang,
  code = false,
  describedBy,
  note,
  answered,
  busy,
  onCheck,
  onGiveUp,
  fieldRef,
}: AnswerFormProps) {
  const m = messages.word;
  const [typed, setTyped] = useState("");
  const [tries, setTries] = useState(0);
  // Of a word or a term, only letters and digits are compared (VOC-10); a command can be just "!!".
  const empty = code ? typed.trim() === "" : !/[\p{L}\p{N}]/u.test(typed);

  return (
    <form
      className="flex flex-1 flex-col gap-4"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        if (answered || empty || busy) return;
        if (!onCheck(typed.trim())) {
          setTyped("");
          setTries(tries + 1);
          fieldRef.current?.focus();
        }
      }}
    >
      <LearningCard>
        {children}
        {!answered && (
          <TextField
            ref={fieldRef}
            label={label}
            describedBy={describedBy}
            lang={lang}
            className={code ? "font-code" : undefined}
            autoComplete="off"
            autoCapitalize="off"
            autoCorrect="off"
            spellCheck={false}
            enterKeyHint="done"
            value={typed}
            onChange={(event) => setTyped(event.target.value)}
          />
        )}
        {note?.(tries)}
      </LearningCard>
      {answered ?? (
        <div className="grid grid-cols-2 gap-2 lg:mx-auto lg:w-full lg:max-w-md">
          <Button
            aria-disabled={busy || undefined}
            onClick={() => {
              if (!busy) onGiveUp();
            }}
          >
            {m.dontKnow}
          </Button>
          <Button
            type="submit"
            variant="primary"
            disabled={empty}
            aria-disabled={busy || undefined}
          >
            {m.check}
            <Key>{messages.keys.enter}</Key>
          </Button>
        </div>
      )}
    </form>
  );
}
