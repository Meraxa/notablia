import type { LessonState } from "@notablia/scheduler";
import { Card } from "@/components/card";
import { Heading } from "@/components/heading";
import { List, ListRowButton } from "@/components/list";
import { Text } from "@/components/text";
import { Button } from "@/components/ui/button";
import { messages } from "@/messages/en";

/** A lesson as the Lessons card lists it. */
export interface LessonsCardLesson {
  itemId: string;
  /** Its number in the course, from 1. */
  number: number;
  title: string;
  unit: string | null;
  state: LessonState;
}

type LessonsCardProps = {
  lessons: readonly LessonsCardLesson[];
  finished: number;
  /** The source is paused: the next lesson can't be started (CRS-19). */
  paused: boolean;
  onOpen: (itemId: string) => void;
};

/** The lessons in order, a group for each run of lessons in the same unit (CRS-1). */
function byUnit(lessons: readonly LessonsCardLesson[]) {
  const groups: { unit: string | null; lessons: LessonsCardLesson[] }[] = [];
  for (const lesson of lessons) {
    const last = groups.at(-1);
    if (last && last.unit === lesson.unit) last.lessons.push(lesson);
    else groups.push({ unit: lesson.unit, lessons: [lesson] });
  }
  return groups;
}

/**
 * A course's lessons on its source screen (CRS-17, CRS-19): how many are
 * finished, **Start** or **Continue** for the next one, and every lesson in
 * order under its unit's title, with its number, title and state. Finished,
 * updated and next lessons open; locked ones, and the next one while the
 * source is paused, can't be selected.
 */
export function LessonsCard({ lessons, finished, paused, onOpen }: LessonsCardProps) {
  const m = messages.lessons;
  const next = lessons.find((lesson) => lesson.state === "next");
  return (
    <Card>
      <Heading>{m.title}</Heading>
      <Text>{m.progress(finished, lessons.length)}</Text>
      {paused && next && <Text tone="muted">{m.paused}</Text>}
      {next && (
        <Button variant="primary" disabled={paused} onClick={() => onOpen(next.itemId)}>
          {finished === 0 ? m.start : m.continue}
        </Button>
      )}
      {byUnit(lessons).map((group) => (
        <div key={group.lessons[0]?.itemId} className="grid gap-2 pt-2">
          {group.unit && (
            <Heading level={3} variant="section">
              {group.unit}
            </Heading>
          )}
          <List>
            {group.lessons.map((lesson) => (
              <ListRowButton
                key={lesson.itemId}
                title={m.row(lesson.number, lesson.title)}
                detail={m.states[lesson.state]}
                disabled={lesson.state === "locked" || (lesson.state === "next" && paused)}
                onSelect={() => onOpen(lesson.itemId)}
              />
            ))}
          </List>
        </div>
      ))}
    </Card>
  );
}
