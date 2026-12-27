import { useEffect, useId, useState } from "react";
import { AskedCard, type AskedCardProps } from "@/components/asked-card";
import { Choices } from "@/components/choices";
import { Entries } from "@/components/note-content";
import { Notice } from "@/components/notice";
import { Text } from "@/components/text";
import type { ListShown } from "@/kinds/list";
import { messages } from "@/messages/en";

/**
 * A list to put in order (EX-10), built on `AskedCard`: the entries of the
 * part in a drawn order, of which the user selects the first one, then the
 * next. A right one moves up into the list with its place. A wrong one stays,
 * and a `Notice` says that something else comes before it. Details show only
 * at the end.
 */
export function OrderCard(props: AskedCardProps<ListShown>) {
  const { content, asked, outcome, busy, onAnswered, choiceRef } = props;
  const m = messages.exercise;
  const id = useId();
  /** How many entries have their place. */
  const [placed, setPlaced] = useState(0);
  const [mistakes, setMistakes] = useState<ReadonlySet<number>>(new Set());
  /** Wrong tries for the place that is asked, so each is announced. */
  const [tries, setTries] = useState(0);
  const textOf = (place: number) => content.entries[place]?.text ?? "";
  const done = asked.places.slice(0, placed);
  const left = asked.drawn.filter((place) => !done.includes(place));
  const last = done.at(-1);

  // The chosen entry has moved up, and took the focus with it.
  useEffect(() => {
    if (placed > 0) choiceRef.current?.focus();
  }, [placed, choiceRef]);

  function choose(text: string) {
    const right = asked.places[placed];
    if (busy || outcome || right === undefined) return;
    if (text !== textOf(right)) {
      setMistakes(new Set(mistakes).add(right));
      setTries(tries + 1);
      return;
    }
    setPlaced(placed + 1);
    setTries(0);
    if (placed + 1 === asked.places.length) onAnswered(mistakes);
  }

  return (
    <AskedCard
      {...props}
      headerId={`${id}-header`}
      status={last === undefined ? "" : m.placed(textOf(last), last + 1)}
    >
      {done.length > 0 && (
        <Entries
          ordered
          start={(asked.places[0] ?? 0) + 1}
          entries={done.map((place) => ({ text: textOf(place), detail: null }))}
        />
      )}
      {left.length > 0 && (
        <>
          <div id={id}>
            <Text>{placed === 0 ? m.first : m.next}</Text>
          </div>
          {tries > 0 && <Notice key={tries}>{m.notYet}</Notice>}
          <Choices
            labelledBy={id}
            describedBy={placed === 0 ? `${id}-header` : undefined}
            choices={left.map(textOf)}
            onChoose={choose}
            firstRef={choiceRef}
          />
        </>
      )}
    </AskedCard>
  );
}
