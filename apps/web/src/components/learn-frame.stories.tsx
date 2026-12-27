import { LearnFrame } from "./learn-frame";
import { LearningCard } from "./learning-card";
import { ProgressBar } from "./progress-bar";
import { Text } from "./text";

export default { title: "Components / Learn frame" };

export const Default = () => (
  <LearnFrame
    leave="End session"
    onLeave={() => {}}
    progress={<ProgressBar done={5} total={12} label="Cards done" valueText="5 of 12 cards" />}
    state={<Text tone="muted">7 left</Text>}
  >
    <LearningCard>
      <Text>What is learned.</Text>
    </LearningCard>
  </LearnFrame>
);
