import type { LessonState } from "@notablia/scheduler";
import { Check, ChevronLeft, ChevronRight, Lock, RefreshCw } from "lucide-react";
import { type ReactNode, type RefObject, useLayoutEffect, useRef } from "react";
import { Heading } from "@/components/heading";
import { Section } from "@/components/section";
import { Text } from "@/components/text";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/cn";
import { messages } from "@/messages/en";

/** A lesson as the path shows it. */
export interface PathLesson {
  itemId: string;
  /** Its number in the course, from 1. */
  number: number;
  title: string;
  unit: string | null;
  state: LessonState;
}

type LessonPathProps = {
  /** The course's ID: another one starts at its own next lesson. */
  course: string;
  lessons: readonly PathLesson[];
  finished: number;
  /** The source is paused: the next lesson can't be started (CRS-19). */
  paused: boolean;
  /** The choice of another course, beside the title (HOME-12). */
  choice?: ReactNode;
  onOpen: (itemId: string) => void;
};

const MARKS = { finished: Check, updated: RefreshCw, locked: Lock } as const;

/** A lesson's number or, once it is finished or while it is locked, what it is. */
function Mark({ lesson: { state, number } }: { lesson: PathLesson }) {
  const Icon = state === "next" ? null : MARKS[state];
  return (
    <span
      aria-hidden="true"
      className={cn(
        "grid size-8 place-items-center rounded-full text-sm font-semibold",
        state === "next" && "bg-accent text-on-accent",
        state === "locked" && "bg-line text-foreground",
        (state === "finished" || state === "updated") && "bg-accent-2-soft text-foreground",
      )}
    >
      {Icon ? <Icon className="size-4" /> : number}
    </span>
  );
}

/** The row itself, scrolled to the lesson at `start` as it appears. */
function Row({
  path,
  start,
  children,
}: {
  path: RefObject<HTMLOListElement | null>;
  start: number;
  children: ReactNode;
}) {
  useLayoutEffect(() => {
    const [first, at] = [0, start].map((i) => path.current?.children[i] as HTMLElement | undefined);
    if (path.current && first && at) path.current.scrollLeft = at.offsetLeft - first.offsetLeft;
  }, [path, start]);
  return (
    // The room around the row keeps focus rings and shadows whole.
    <ol
      ref={path}
      data-scrolls-sideways
      className="relative -m-2 flex gap-4 overflow-x-auto p-2 motion-safe:scroll-smooth"
    >
      {children}
    </ol>
  );
}

/**
 * **Lessons** on the home page: a course's lessons in a row (HOME-11): finished, updated and next ones open,
 * the later ones are locked. It starts one lesson before the next, so the way
 * so far stays in view, and scrolls sideways.
 */
export function LessonPath({ course, lessons, finished, paused, choice, onOpen }: LessonPathProps) {
  const m = messages.lessons;
  const path = useRef<HTMLOListElement>(null);
  const start = Math.max(0, lessons.findIndex((lesson) => lesson.state === "next") - 1);
  const scroll = (direction: 1 | -1) =>
    path.current?.scrollBy({ left: direction * path.current.clientWidth * 0.8 });
  return (
    <Section
      id="lessons"
      title={messages.home.lessons}
      beside={choice}
      end={
        <>
          <Text tone="muted">{m.progress(finished, lessons.length)}</Text>
          <Button variant="icon" aria-label={messages.home.earlier} onClick={() => scroll(-1)}>
            <ChevronLeft aria-hidden="true" className="size-5" />
          </Button>
          <Button variant="icon" aria-label={messages.home.later} onClick={() => scroll(1)}>
            <ChevronRight aria-hidden="true" className="size-5" />
          </Button>
        </>
      }
    >
      {paused && finished < lessons.length && <Text tone="muted">{m.paused}</Text>}
      <Row key={course} path={path} start={start}>
        {lessons.map((lesson) => {
          const { itemId, title, unit, state } = lesson;
          const opens = state !== "locked" && !(state === "next" && paused);
          const content = (
            <>
              <Mark lesson={lesson} />
              <span className="grid gap-1">
                {unit && <span className="text-xs text-muted">{unit}</span>}
                <Heading level={3} variant="title">
                  {title}
                </Heading>
                <span className="text-sm text-muted">{m.states[state]}</span>
              </span>
            </>
          );
          return (
            <li key={itemId} className="w-48 shrink-0">
              {opens ? (
                <Button
                  variant="card"
                  className={cn("min-h-44 gap-3", state === "next" && "border-2 border-accent")}
                  onClick={() => onOpen(itemId)}
                >
                  {content}
                </Button>
              ) : (
                <div className="flex h-full min-h-44 flex-col gap-3 rounded-lg border border-line p-5">
                  {content}
                </div>
              )}
            </li>
          );
        })}
      </Row>
    </Section>
  );
}
