import { Heading } from "./heading";
import { LearningCard } from "./learning-card";
import { Markdown } from "./markdown";
import { Text } from "./text";

export default { title: "Components / Learning card" };

export const Default = () => (
  <LearningCard>
    <Text tone="muted" size="sm">
      How notablia works
    </Text>
    <Heading level={1} variant="display">
      Spaced repetition
    </Heading>
    <Markdown>Items come back **just before** you would forget them.</Markdown>
  </LearningCard>
);
