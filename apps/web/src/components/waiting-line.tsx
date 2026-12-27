import type { LucideIcon } from "lucide-react";
import { Text } from "@/components/text";
import { Button } from "@/components/ui/button";
import { messages } from "@/messages/en";

type WaitingLineProps = {
  icon: LucideIcon;
  /** Such as "Your agent wrote a new source: Hokusai." */
  children: string;
  onReview: () => void;
  onLater: () => void;
};

/** Something that waits for the user, below **Your cards** (HOME-10): **Review** opens it, **Later** hides the line. */
export function WaitingLine({ icon: Icon, children, onReview, onLater }: WaitingLineProps) {
  const m = messages.today;
  return (
    <div className="flex flex-1 flex-wrap items-center gap-x-4 gap-y-2 rounded-lg border border-line bg-surface py-2 pr-3 pl-5">
      <Icon aria-hidden="true" className="size-5 shrink-0 text-accent-2" />
      <div className="flex-1">
        <Text>{children}</Text>
      </div>
      <div className="flex gap-2">
        <Button onClick={onReview}>{m.review}</Button>
        <Button variant="quiet" onClick={onLater}>
          {m.later}
        </Button>
      </div>
    </div>
  );
}
