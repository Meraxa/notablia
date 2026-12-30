import { Heading } from "@/components/heading";
import { Key } from "@/components/key";
import { Text } from "@/components/text";
import { Button } from "@/components/ui/button";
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

/** **Your cards** (HOME-8): how many wait today, what they are and where they come from, and **Start learning**. */
export function LearnCard({ due, newToday, quotes, bySource, onLearn }: LearnCardProps) {
  const m = messages.home;
  return (
    <section className="grid content-start gap-2 rounded-lg bg-accent-soft p-7">
      <Text size="sm" weight="semibold">
        {m.yourCards}
      </Text>
      <Heading variant="display">{m.cards(due + newToday + (quotes ?? 0))}</Heading>
      <Text>{m.whatTheyAre(due, newToday, quotes ?? 0)}</Text>
      <ul className="grid gap-1 text-sm">
        {bySource.map(({ feedId, title, count, onLearn: learnSource }) => (
          <li key={feedId} className="flex items-center justify-between gap-3">
            <span className="wrap-anywhere">
              <strong className="font-semibold">{count}</strong> {title}
            </span>
            <Button aria-label={messages.sourceLearning.learnFor(title)} onClick={learnSource}>
              {messages.sourceLearning.learn}
            </Button>
          </li>
        ))}
      </ul>
      <div className="flex flex-wrap items-center gap-4 pt-4">
        <Button variant="primary" className="min-h-13 px-7 text-lg" onClick={onLearn}>
          {m.startLearning} <Key>{messages.keys.enter}</Key>
        </Button>
      </div>
    </section>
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
