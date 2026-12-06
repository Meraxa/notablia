import { Heading } from "./heading";

export default { title: "Components / Heading" };

export const Variants = () => (
  <div className="grid max-w-sm gap-4">
    <Heading level={1} variant="screen">
      Add a source
    </Heading>
    <Heading variant="section">Your sources</Heading>
    <Heading variant="title">How notablia works</Heading>
    <Heading level={3} variant="display">
      Spaced repetition
    </Heading>
  </div>
);

export const LongTitle = () => (
  <div className="max-w-sm">
    <Heading variant="title">
      A rather long feed title that needs two lines on a phone: Notes on security engineering
    </Heading>
  </div>
);
