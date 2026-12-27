import { type ComponentProps, useRef } from "react";
import { QuoteQuestionCard } from "./quote-question";

export default { title: "Components / Quote question" };

const TEXT =
  "As the art of reading (after a certain stage in one's education) is the art of skipping, so the art of being wise is the art of knowing **what to overlook**.";
const work = {
  type: "book",
  title: "The Principles of Psychology",
  author: "William James",
} as const;

function Story(props: Partial<ComponentProps<typeof QuoteQuestionCard>>) {
  const choice = useRef<HTMLButtonElement>(null);
  const field = useRef<HTMLInputElement>(null);
  return (
    <div className="grid max-w-xl gap-6">
      <QuoteQuestionCard
        text={TEXT}
        work={work}
        question={{
          ask: "work",
          works: ["Meditations", "Memory", "The Principles of Psychology", "Walden"],
        }}
        onAnswer={() => {}}
        choiceRef={choice}
        fieldRef={field}
        {...props}
      />
    </div>
  );
}

/** Nothing on the card says where the quote is from (QUO-4). */
export const WhichBook = () => <Story />;

/** Three long titles of a podcast's episodes. */
export const WhichEpisode = () => (
  <Story
    text="You don't remember what you read. You remember what you recall."
    work={{ type: "podcast", title: "Episode 12: Why we forget", author: null }}
    question={{
      ask: "work",
      works: [
        "Episode 12: Why we forget",
        "Episode 47: What sleep does to everything you learned during a long day",
        "Episode 9: Attention",
      ],
    }}
  />
);

/** The key phrase is a gap, and the work shows (QUO-6). */
export const Gap = () => <Story question={{ ask: "phrase", phrase: "what to overlook" }} />;
