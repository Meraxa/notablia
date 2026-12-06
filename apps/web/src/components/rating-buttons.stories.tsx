import { RatingButtons } from "./rating-buttons";

export default { title: "Components / Rating buttons" };

const noop = () => {};

/** A new card: its learning steps, or Easy straight to review (SCH-2). */
export const NewCard = () => (
  <div className="max-w-lg">
    <RatingButtons
      intervals={{
        1: { amount: 1, unit: "min" },
        2: { amount: 6, unit: "min" },
        3: { amount: 10, unit: "min" },
        4: { amount: 2, unit: "mo" },
      }}
      onRate={noop}
    />
  </div>
);

/** A card in review, remembered for a long time. */
export const LongReview = () => (
  <div className="max-w-lg">
    <RatingButtons
      intervals={{
        1: { amount: 10, unit: "min" },
        2: { amount: 8, unit: "mo" },
        3: { amount: 1.2, unit: "y" },
        4: { amount: 2.5, unit: "y" },
      }}
      onRate={noop}
    />
  </div>
);

/** While a rating is being stored. */
export const Disabled = () => (
  <div className="max-w-lg">
    <RatingButtons
      intervals={{
        1: { amount: 1, unit: "min" },
        2: { amount: 6, unit: "min" },
        3: { amount: 10, unit: "min" },
        4: { amount: 2, unit: "mo" },
      }}
      onRate={noop}
      disabled
    />
  </div>
);
