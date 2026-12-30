import type { ComponentProps } from "react";
import { LearnFrame } from "./learn-frame";
import { LearningCard } from "./learning-card";
import { ProgressBar } from "./progress-bar";
import { Text } from "./text";

export default { title: "Components / Learn frame" };

function frame(title?: ComponentProps<typeof LearnFrame>["title"]) {
  return () => (
    <LearnFrame
      leave="End session"
      onLeave={() => {}}
      progress={<ProgressBar done={5} total={12} label="Cards done" valueText="5 of 12 cards" />}
      state={<Text tone="muted">7 left</Text>}
      title={title}
    >
      <LearningCard>
        <Text>What is learned.</Text>
      </LearningCard>
    </LearnFrame>
  );
}

export const Default = frame();
const longTitle = "Field notes on software architecture, operations and long-running systems";
export const OneSource = frame({ name: longTitle, hidden: false });
export const HiddenTitle = frame({ name: longTitle, hidden: true });
