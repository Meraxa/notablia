import type { NextReview } from "@notablia/scheduler";
import { useRef } from "react";
import { Heading } from "@/components/heading";
import { useFocusOnOpen } from "@/components/screen";
import { Text } from "@/components/text";
import { Button } from "@/components/ui/button";
import { messages } from "@/messages/en";

type DoneProps = {
  /** How many cards were rated in the session. */
  rated: number;
  /** When the next card is due; null without any. */
  next: NextReview | null;
  onBack: () => void;
};

/** The end of a session: how many cards were rated and when the next review is (SCH-13). */
export function Done({ rated, next, onBack }: DoneProps) {
  const m = messages.done;
  const page = useRef<HTMLDivElement>(null);
  useFocusOnOpen(page);
  return (
    <div
      ref={page}
      className="mx-auto grid w-full max-w-md content-center justify-items-center gap-3 py-12 text-center"
    >
      <Heading level={1} variant="display">
        {m.title}
      </Heading>
      <Text>{m.rated(rated)}</Text>
      {next && <Text tone="muted">{m.nextReview(next)}</Text>}
      <Button variant="primary" className="mt-2" onClick={onBack}>
        {m.backToStart}
      </Button>
    </div>
  );
}
