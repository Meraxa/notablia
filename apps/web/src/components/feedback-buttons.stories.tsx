import { FeedbackButtons } from "./feedback-buttons";

export default { title: "Components / Feedback buttons" };

const noop = () => {};

export const Default = () => (
  <div className="max-w-lg">
    <FeedbackButtons onFeedback={noop} />
  </div>
);

/** While the feedback is being stored. */
export const Disabled = () => (
  <div className="max-w-lg">
    <FeedbackButtons onFeedback={noop} disabled />
  </div>
);
