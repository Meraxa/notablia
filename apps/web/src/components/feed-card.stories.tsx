import { FeedCard } from "./feed-card";

export default { title: "Components / Feed card" };

export const Default = () => (
  <FeedCard
    title="How notablia works"
    description="A short course in four lessons: spaced repetition, ratings, sessions and sources."
    onAdd={() => {}}
  />
);
