import type { NextReview } from "@notablia/scheduler";
import { useRef } from "react";
import { Heading } from "@/components/heading";
import { Key } from "@/components/key";
import { useFocusOnOpen } from "@/components/screen";
import { Text } from "@/components/text";
import { Button } from "@/components/ui/button";
import type { LearningSource } from "@/lib/session";
import { useEnter } from "@/lib/use-enter";
import { messages } from "@/messages/en";

type DoneProps = {
  /** How many cards the session showed (SCH-17). */
  shown: number;
  /**
   * With the session at its size and more left today, how much more: the
   * screen offers **Keep going** (SCH-18). Null when nothing is left today.
   */
  waiting: number | null;
  /** With nothing left today, when the next card is due; null without any. */
  next: NextReview | null;
  scope?: {
    source: LearningSource;
    mixed: number;
    offered: number | null;
    onExtra: (count: number) => void;
  };
  onKeepGoing: () => void;
  onBack: () => void;
};

/**
 * The end of a session (SCH-13): how many cards it showed and either how many
 * more are waiting today, with **Keep going**, or that the day is done and
 * when the next review is. Both offer **Back to the home page**.
 */
export function Done({ shown, waiting, next, scope, onKeepGoing, onBack }: DoneProps) {
  const m = messages.done;
  const scoped = messages.sourceLearning;
  const label =
    scope?.offered != null ? scoped.extra(scope.offered, scope.source.sort === "vocabulary") : null;
  const page = useRef<HTMLDivElement>(null);
  useFocusOnOpen(page);
  useEnter(waiting === null ? onBack : onKeepGoing);
  return (
    <div
      ref={page}
      className="mx-auto grid w-full max-w-md content-center justify-items-center gap-3 py-12 text-center"
    >
      <Heading level={1} variant="display">
        {scope ? scoped.done(scope.source.title) : waiting === null ? m.title : m.sessionDone}
      </Heading>
      <Text>{m.wentThrough(shown)}</Text>
      {scope && waiting === null && <Text tone="muted">{scoped.nothing(scope.source.title)}</Text>}
      {scope && scope.mixed > 0 && <Text tone="muted">{scoped.mixedWaiting(scope.mixed)}</Text>}
      {scope && scope.offered !== null && label ? (
        <div className="mt-2 flex flex-wrap justify-center gap-2">
          <Button
            variant="primary"
            aria-label={scoped.extraFor(label, scope.source.title)}
            onClick={() => {
              if (scope.offered !== null) scope.onExtra(scope.offered);
            }}
          >
            {label}
          </Button>
          <Button onClick={onBack}>
            {m.backToHome}
            <Key>{messages.keys.enter}</Key>
          </Button>
        </div>
      ) : waiting === null ? (
        <>
          {next && <Text tone="muted">{m.nextReview(next)}</Text>}
          <Button variant="primary" className="mt-2" onClick={onBack}>
            {m.backToHome}
            <Key>{messages.keys.enter}</Key>
          </Button>
        </>
      ) : (
        <>
          <Text tone="muted">{m.waiting(waiting)}</Text>
          <div className="mt-2 flex flex-wrap justify-center gap-2">
            <Button variant="primary" onClick={onKeepGoing}>
              {m.keepGoing}
              <Key>{messages.keys.enter}</Key>
            </Button>
            <Button onClick={onBack}>{m.backToHome}</Button>
          </div>
        </>
      )}
    </div>
  );
}
