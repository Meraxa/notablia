import { X } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { AskedCard, type AskedCardProps } from "@/components/asked-card";
import { Choices } from "@/components/choices";
import { DiagramWith } from "@/components/diagram";
import { MainButton } from "@/components/main-button";
import { Text } from "@/components/text";
import type { DiagramShown } from "@/kinds/diagram";
import { type LabelLook, questionFor } from "@/lib/diagram-words";
import { useEnter } from "@/lib/use-enter";
import { messages } from "@/messages/en";

/**
 * A diagram's hidden labels to put back into their places (DIA-7 to DIA-13),
 * built on `AskedCard`: one empty place is marked at a time, in a drawn order,
 * with the labels that have no place yet beside the diagram. A right choice
 * puts the label there and marks the next place at once; a wrong one shows
 * the right label there, until **Continue**.
 */
export function FillCard(props: AskedCardProps<DiagramShown>) {
  const { content, asked, outcome, busy, onAnswered, choiceRef, continueRef } = props;
  const m = messages.diagram;
  const id = useId();
  const [at, setAt] = useState(0);
  const [mistakes, setMistakes] = useState<ReadonlySet<number>>(new Set());
  const [wrong, setWrong] = useState<string | null>(null);
  const goOn = useRef<HTMLButtonElement>(null);
  const [status, setStatus] = useState("");

  const labels = asked.drawn.map((place) => content.asked[place] ?? "");
  const right = labels[at] ?? "";
  const last = at + 1 === labels.length;
  const paused = wrong !== null;
  // The labels of other parts, and those that have their place, show.
  const looksAt = (now: number, look: LabelLook) =>
    new Map(
      labels.slice(now).map((label, index) => [label, index === 0 ? look : ("hidden" as const)]),
    );
  const looks = looksAt(at, paused ? "found" : "marked");

  // The chosen button goes with its label, so the first one left takes the
  // focus, or what goes on. The page stays where it is (DIA-13).
  const step = `${at} ${paused}`;
  const shown = useRef(step);
  useEffect(() => {
    if (shown.current === step) return;
    shown.current = step;
    const next = paused ? goOn.current : (continueRef.current ?? choiceRef.current);
    next?.focus({ preventScroll: true });
  }, [step, paused, choiceRef, continueRef]);

  // Before the session's own Enter, which would go on without showing how it went (EX-12).
  useEnter(paused && !busy ? goOnAfterMistake : null);

  function choose(choice: string) {
    const place = asked.drawn[at];
    if (busy || outcome || paused || place === undefined) return;
    const isRight = choice === right;
    const now = isRight ? mistakes : new Set(mistakes).add(place);
    setMistakes(now);
    if (!isRight) {
      setWrong(choice);
      setStatus(messages.exercise.notQuite(right));
    } else if (!last) {
      const following = labels[at + 1] ?? "";
      setStatus(m.rightNext(right, questionFor(content, looksAt(at + 1, "marked"), following)));
      setAt(at + 1);
    }
    // Rated with the last answer, also while it still shows what was right (EX-13).
    if (last) onAnswered(now);
  }

  /** After a wrong choice: the next place, or once the answer is stored, how it went. */
  function goOnAfterMistake() {
    if (last && !outcome) return;
    setWrong(null);
    setStatus("");
    if (!last) setAt(at + 1);
  }

  return (
    <AskedCard
      {...props}
      // What was right shows until Continue, also for the last place.
      outcome={paused ? null : outcome}
      headerId={`${id}-header`}
      status={status}
    >
      <DiagramWith diagram={content} looks={looks}>
        <div aria-hidden="true">
          <Text tone="muted">{m.which}</Text>
        </div>
        <p id={id} className="sr-only">
          {questionFor(content, looks, right)}
        </p>
        <Choices
          labelledBy={id}
          describedBy={at === 0 ? `${id}-header` : undefined}
          choices={labels.slice(at).sort((a, b) => a.localeCompare(b, "en"))}
          right={paused ? right : undefined}
          wrong={wrong ?? undefined}
          disabled={paused}
          onChoose={choose}
          firstRef={choiceRef}
        />
        {paused && (
          <>
            <p aria-hidden="true" className="flex items-center gap-1.5 font-semibold text-danger">
              <X aria-hidden="true" className="size-5 shrink-0" />
              {messages.exercise.notQuite(right)}
            </p>
            <MainButton
              ref={goOn}
              shortcut={messages.keys.enter}
              aria-disabled={busy || undefined}
              onClick={goOnAfterMistake}
            >
              {messages.word.continue}
            </MainButton>
          </>
        )}
      </DiagramWith>
    </AskedCard>
  );
}
