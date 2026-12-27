import { type RefObject, useId } from "react";
import { AnswerForm } from "@/components/answer-form";
import { Choices } from "@/components/choices";
import { Heading } from "@/components/heading";
import { LearningCard } from "@/components/learning-card";
import { Notice } from "@/components/notice";
import { QuoteText, QuoteWork } from "@/components/quote-card";
import { Text } from "@/components/text";
import type { QuoteContent } from "@/kinds";
import type { QuoteQuestion } from "@/kinds/quote/questions";
import { messages } from "@/messages/en";

export type QuoteQuestionProps = Pick<QuoteContent, "text" | "work"> & {
  question: QuoteQuestion;
  /** What the user chose or typed; null for **I don't know**. */
  onAnswer: (given: string | null) => void;
  /** A note at the end of the card. */
  notice?: string | null;
  /** The first work, which takes focus for each card. */
  choiceRef: RefObject<HTMLButtonElement | null>;
  /** The text field, which takes focus for each card. */
  fieldRef: RefObject<HTMLInputElement | null>;
};

/**
 * What a quote's card asks before it shows everything (QUO-4 to QUO-6): the
 * work the quote is from, to choose, or its key phrase, to type into the gap.
 * Everything that gives the answer away is missing, the source's title too.
 */
export function QuoteQuestionCard({
  text,
  work,
  question,
  onAnswer,
  notice = null,
  choiceRef,
  fieldRef,
}: QuoteQuestionProps) {
  const m = messages.quote;
  const id = useId();
  const heading = (
    <Heading level={1} hidden>
      {messages.session.quote}
    </Heading>
  );
  if (question.ask === "phrase") {
    return (
      <AnswerForm
        label={m.whatIsMissing}
        describedBy={id}
        busy={false}
        answered={null}
        note={() => notice && <Notice>{notice}</Notice>}
        onCheck={(typed) => {
          onAnswer(typed);
          return true;
        }}
        onGiveUp={() => onAnswer(null)}
        fieldRef={fieldRef}
      >
        {heading}
        <div id={id} className="grid gap-4">
          <QuoteText asks gap={question.phrase}>
            {text}
          </QuoteText>
          <QuoteWork {...work} />
        </div>
      </AnswerForm>
    );
  }
  return (
    <LearningCard>
      {heading}
      <div id={`${id}-quote`}>
        <QuoteText asks>{text}</QuoteText>
      </div>
      <div id={id}>
        <Text tone="muted">{m.whichWork[work.type]}</Text>
      </div>
      <Choices
        labelledBy={id}
        describedBy={`${id}-quote`}
        choices={question.works}
        onChoose={onAnswer}
        firstRef={choiceRef}
      />
      {notice && <Notice>{notice}</Notice>}
    </LearningCard>
  );
}
