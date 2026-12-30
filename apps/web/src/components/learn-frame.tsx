import { X } from "lucide-react";
import type { ReactNode } from "react";
import { Text } from "@/components/text";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/cn";

type LearnFrameProps = {
  /** What leaves it, such as "End session". */
  leave: string;
  onLeave: () => void;
  /** How far the user is, such as a `ProgressBar`. */
  progress: ReactNode;
  /** How much is left, or which lesson it is. */
  state: ReactNode;
  title?: { name: string; hidden: boolean };
  children: ReactNode;
};

/**
 * What fills the window in a session or a lesson (HOME-21): the button that
 * leaves, how far the user is, and below one card with its buttons.
 */
export function LearnFrame({ leave, onLeave, progress, state, title, children }: LearnFrameProps) {
  return (
    <div className="mx-auto flex w-full max-w-xl flex-col gap-4 lg:gap-6 lg:py-4">
      <header className="flex min-h-14 flex-wrap items-center gap-x-6">
        <Button onClick={onLeave}>
          <X aria-hidden="true" className="size-5" />
          {leave}
        </Button>
        <div className="order-last w-full lg:order-none lg:w-auto lg:flex-1">{progress}</div>
        <div aria-live="polite" className="ml-auto lg:ml-0">
          {state}
        </div>
        {title && (
          <div className={cn("order-last w-full pt-2", title.hidden && "invisible")}>
            <Text size="sm" tone="muted">
              {title.name}
            </Text>
          </div>
        )}
      </header>
      {children}
    </div>
  );
}
