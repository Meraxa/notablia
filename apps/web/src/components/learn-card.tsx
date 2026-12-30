import { useState } from "react";
import { Heading } from "@/components/heading";
import { Key } from "@/components/key";
import { Text } from "@/components/text";
import { Button } from "@/components/ui/button";
import { Disclosure } from "@/components/ui/disclosure";
import { messages } from "@/messages/en";

type LearnCardProps = {
  due: number;
  newToday: number;
  /** Today's quotes left; null while the user has no quotes. */
  quotes: number | null;
  /** The cards of each source with at least one, the most first (HOME-8). */
  bySource: readonly { feedId: string; title: string; count: number; onLearn: () => void }[];
  onLearn: () => void;
};

const SHOWN_SOURCES = 5;

/** **Your cards** (HOME-8, HOME-22): the mixed action first, with one action per source below it. */
export function LearnCard({ due, newToday, quotes, bySource, onLearn }: LearnCardProps) {
  const m = messages.home;
  const [expanded, setExpanded] = useState(false);
  const hasMore = bySource.length > SHOWN_SOURCES;
  return (
    <section className="grid content-start gap-2 rounded-lg bg-accent-soft p-7">
      <Text size="sm" weight="semibold">
        {m.yourCards}
      </Text>
      <Heading variant="display">{m.cards(due + newToday + (quotes ?? 0))}</Heading>
      <Text>{m.whatTheyAre(due, newToday, quotes ?? 0)}</Text>
      <Button
        variant="primary"
        className="my-2 min-h-13 justify-self-start px-7 text-lg"
        onClick={onLearn}
      >
        {m.startLearning} <Key>{messages.keys.enter}</Key>
      </Button>
      <div className="grid w-full max-w-lg gap-1">
        <SourceRows sources={hasMore ? bySource.slice(0, SHOWN_SOURCES) : bySource} />
        {hasMore && (
          <Disclosure
            open={expanded}
            onOpenChange={setExpanded}
            summary={expanded ? m.hideSources : m.showSources(bySource.length)}
          >
            {expanded && <SourceRows sources={bySource.slice(SHOWN_SOURCES)} />}
          </Disclosure>
        )}
      </div>
    </section>
  );
}

function SourceRows({ sources }: { sources: LearnCardProps["bySource"] }) {
  return (
    <ul className="grid gap-1 text-sm">
      {sources.map(({ feedId, title, count, onLearn }) => (
        <li key={feedId} className="flex items-center justify-between gap-3">
          <span className="wrap-anywhere">
            <strong className="font-semibold">{count}</strong> {title}
          </span>
          <Button aria-label={messages.sourceLearning.learnFor(title)} onClick={onLearn}>
            {messages.sourceLearning.learn}
          </Button>
        </li>
      ))}
    </ul>
  );
}

/** **Your cards** with nothing left today (HOME-9): how it went, and when the next review comes. */
export function DoneCard({ title, lines }: { title: string; lines: readonly string[] }) {
  return (
    <section className="grid content-start gap-2 rounded-lg bg-accent-2-soft p-7">
      <Text size="sm" weight="semibold">
        {messages.home.yourCards}
      </Text>
      <Heading variant="display">{title}</Heading>
      {lines.map((line) => (
        <Text key={line}>{line}</Text>
      ))}
    </section>
  );
}
