import { type Interval, RATINGS, type Rating } from "@notablia/scheduler";
import type { Ref } from "react";
import { Key } from "@/components/key";
import { Button } from "@/components/ui/button";
import { messages } from "@/messages/en";

type RatingButtonsProps = {
  /** When the card would come back with each rating (SCH-2). */
  intervals: Record<Rating, Interval>;
  onRate: (rating: Rating) => void;
  disabled?: boolean;
  /** The **Good** button, which takes focus once the card is turned over. */
  goodRef?: Ref<HTMLButtonElement>;
};

/**
 * Again, Hard, Good and Easy, each with when the card would come back
 * (SCH-1, SCH-2). The keys 1 to 4 do the same (`Session`).
 */
export function RatingButtons({
  intervals,
  onRate,
  disabled = false,
  goodRef,
}: RatingButtonsProps) {
  return (
    <div className="grid grid-cols-4 gap-2">
      {Object.values(RATINGS).map((rating) => (
        <Button
          key={rating}
          ref={rating === RATINGS.good ? goodRef : undefined}
          aria-keyshortcuts={String(rating)}
          className="px-1 py-2 leading-tight lg:min-h-16 lg:justify-between lg:px-4"
          disabled={disabled}
          onClick={() => onRate(rating)}
        >
          <span className="grid lg:text-left">
            {messages.session.ratings[rating]}
            {/* Screen readers read "Good 10 min"; the grid hides the space. */}{" "}
            <span className="text-xs font-normal text-muted">
              {messages.session.interval(intervals[rating])}
            </span>
          </span>
          <span className="hidden lg:inline-flex">
            <Key>{String(rating)}</Key>
          </span>
        </Button>
      ))}
    </div>
  );
}
