import { X } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { AskedCard, type AskedCardProps } from "@/components/asked-card";
import { Choices } from "@/components/choices";
import { MainButton } from "@/components/main-button";
import { Text } from "@/components/text";
import type { ComparisonShown } from "@/kinds/comparison";
import type { ListShown } from "@/kinds/list";
import { useEnter } from "@/lib/use-enter";
import { messages } from "@/messages/en";

/**
 * Details to match to their entries, or statements to their sides (EX-11),
 * built on `AskedCard`: one text at a time in a drawn order, with the entries
 * or the sides to choose from. A right choice shows the next text at once; a
 * wrong one shows the right one, until **Continue**.
 */
export function MatchCard(props: AskedCardProps<ListShown | ComparisonShown>) {
  const { content, asked, outcome, busy, onAnswered, choiceRef, continueRef } = props;
  const m = messages.exercise;
  const id = useId();
  const [at, setAt] = useState(0);
  const [mistakes, setMistakes] = useState<ReadonlySet<number>>(new Set());
  const [wrong, setWrong] = useState<string | null>(null);
  const goOn = useRef<HTMLButtonElement>(null);
  const [status, setStatus] = useState("");

  const row = (place: number | undefined): { text: string; right: string } => {
    if (place === undefined) return { text: "", right: "" };
    if (content.kind === "comparison") {
      const statement = content.statements[place];
      return { text: statement?.text ?? "", right: statement?.side ?? "" };
    }
    const entry = content.entries[place];
    return { text: entry?.detail ?? "", right: entry?.text ?? "" };
  };
  const { text, right } = row(asked.drawn[at]);
  const last = at + 1 === asked.drawn.length;
  const choices =
    content.kind === "comparison" ? content.sides : asked.places.map((place) => row(place).right);

  // A wrong choice turns the choices off, and Continue goes when it is used.
  const paused = wrong !== null;
  const wasPaused = useRef(false);
  useEffect(() => {
    if (paused) goOn.current?.focus();
    else if (wasPaused.current) (continueRef.current ?? choiceRef.current)?.focus();
    wasPaused.current = paused;
  }, [paused, choiceRef, continueRef]);

  // Before the session's own Enter, which would go on without showing how it went (EX-12).
  useEnter(paused && !busy ? goOnAfterMistake : null);

  function choose(choice: string) {
    const place = asked.drawn[at];
    if (busy || outcome || paused || place === undefined) return;
    const isRight = choice === right;
    const now = isRight ? mistakes : new Set(mistakes).add(place);
    setMistakes(now);
    if (isRight && !last) {
      setStatus(m.rightNext(row(asked.drawn[at + 1]).text));
      setAt(at + 1);
    } else if (!isRight) {
      setWrong(choice);
      setStatus(m.notQuite(right));
    }
    // Rated with the last answer, also while it still shows what was right (EX-13).
    if (last) onAnswered(now);
  }

  /** After a wrong choice: the next text, or once the answer is stored, how it went. */
  function goOnAfterMistake() {
    if (last && !outcome) return;
    setWrong(null);
    setStatus("");
    if (!last) setAt(at + 1);
  }

  return (
    <AskedCard
      {...props}
      // What was right shows until Continue, also for the last text.
      outcome={paused ? null : outcome}
      headerId={`${id}-header`}
      status={status}
      actions={
        paused && (
          <MainButton
            ref={goOn}
            shortcut={messages.keys.enter}
            aria-disabled={busy || undefined}
            onClick={goOnAfterMistake}
          >
            {messages.word.continue}
          </MainButton>
        )
      }
    >
      <div id={id} className="grid gap-3">
        <Text tone="muted" size="sm">
          {m.question(at + 1, asked.drawn.length)}
        </Text>
        <p className="font-content text-lg leading-snug font-semibold text-foreground wrap-anywhere">
          {text}
        </p>
        <Text tone="muted">{content.kind === "comparison" ? m.trueFor : m.whichOne}</Text>
      </div>
      <Choices
        labelledBy={id}
        describedBy={at === 0 ? `${id}-header` : undefined}
        choices={choices}
        right={paused ? right : undefined}
        wrong={wrong ?? undefined}
        disabled={paused}
        onChoose={choose}
        firstRef={choiceRef}
      />
      {paused && (
        <p aria-hidden="true" className="flex items-center gap-1.5 font-semibold text-danger">
          <X aria-hidden="true" className="size-5 shrink-0" />
          {m.notQuite(right)}
        </p>
      )}
    </AskedCard>
  );
}
