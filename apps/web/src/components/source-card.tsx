import { BookOpen, Languages, NotebookText, Plus, Quote } from "lucide-react";
import { Badge } from "@/components/badge";
import { ShareBar } from "@/components/share-bar";
import { Button } from "@/components/ui/button";
import type { SourceSort } from "@/lib/library";
import { messages } from "@/messages/en";

const ICONS = { course: BookOpen, vocabulary: Languages, quotes: Quote, notes: NotebookText };

export type SourceCardProps = {
  sort: SourceSort;
  title: string;
  /** Items to memorize by how far they are (STAT-11); null for a source without any. */
  states: { known: number; learning: number; notStarted: number } | null;
  itemCount: number;
  /** A course's finished and all lessons. */
  lessons: { finished: number; total: number } | null;
  /** How many of today's cards come from it. */
  today: number;
  update: boolean;
  paused: boolean;
  onOpen: () => void;
};

/** One of the user's sources in **Library** (HOME-13), which opens its panel. */
export function SourceCard(props: SourceCardProps) {
  const m = messages.library;
  const { sort, title, states, itemCount, lessons, today, update, paused, onOpen } = props;
  const Icon = ICONS[sort];
  const all = states ? states.known + states.learning + states.notStarted : 0;
  const s = messages.statistics;
  return (
    <Button variant="card" className="gap-4" onClick={onOpen}>
      <span className="flex items-center gap-4">
        <span
          aria-hidden="true"
          className={
            sort === "course"
              ? "grid size-12 shrink-0 place-items-center rounded-md bg-accent-soft"
              : "grid size-12 shrink-0 place-items-center rounded-md bg-accent-2-soft"
          }
        >
          <Icon className="size-5" />
        </span>
        <span className="grid min-w-0">
          <span className="text-sm text-muted">{m.sorts[sort]}</span>{" "}
          <strong className="font-content text-lg leading-tight font-semibold wrap-anywhere">
            {title}
          </strong>
        </span>
      </span>
      {states && all > 0 && (
        <ShareBar
          barOnly
          parts={[
            { value: states.known, text: s.known(states.known) },
            { value: states.learning, text: s.learning(states.learning) },
            { value: states.notStarted, text: s.notStarted(states.notStarted) },
          ]}
        />
      )}
      <span className="mt-auto flex flex-wrap items-center justify-between gap-2">
        <span className="text-sm text-muted">
          {m.detail(
            lessons,
            states && all > 0 ? { known: states.known, learning: states.learning, all } : null,
            itemCount,
          )}
        </span>{" "}
        <span className="flex flex-wrap gap-1">
          {paused && <Badge>{m.paused}</Badge>}
          {!paused && today > 0 && <Badge>{m.today(today)}</Badge>}
          {update && <Badge>{m.update}</Badge>}
        </span>
      </span>
    </Button>
  );
}

/** The last card of **Library** (HOME-15): **Add something to learn**. */
export function AddCard({ onAdd }: { onAdd: () => void }) {
  const m = messages.library;
  return (
    <Button
      variant="card"
      className="items-center justify-center gap-1 border-dashed border-line-strong bg-transparent text-center"
      onClick={onAdd}
    >
      <Plus aria-hidden="true" className="size-5" />
      <strong className="font-content text-lg font-semibold">{m.add}</strong>
      <span className="text-sm text-muted">{m.addHint}</span>
    </Button>
  );
}
