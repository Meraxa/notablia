import { useRef } from "react";
import { Heading } from "@/components/heading";
import { Key } from "@/components/key";
import { useFocusOnOpen } from "@/components/screen";
import { Text } from "@/components/text";
import { Button } from "@/components/ui/button";
import { useEnter } from "@/lib/use-enter";
import { messages } from "@/messages/en";

type LessonFinishedProps = {
  /**
   * How the lesson ended: `lesson` finished, `course` finished with its last
   * lesson (CRS-9), or `read` again to its end (CRS-11).
   */
  end: "lesson" | "course" | "read";
  /** The course's title. */
  course: string;
  /** How many items joined the user's reviews (CRS-9). */
  joined: number;
  /** Opens the next lesson; null when there is none to start, such as on a paused source. */
  onNext: (() => void) | null;
  /** Returns to the screen the lesson was opened from. */
  onDone: () => void;
};

/**
 * The end of a lesson (CRS-9, CRS-11): "Lesson finished" and how many items
 * join the user's reviews, with **Next lesson** and **Done**; after the
 * course's last lesson, "You finished …"; after reading a lesson again, that
 * it changed nothing.
 */
export function LessonFinished({ end, course, joined, onNext, onDone }: LessonFinishedProps) {
  const m = messages.lesson;
  const page = useRef<HTMLDivElement>(null);
  useFocusOnOpen(page);
  useEnter(onNext && end === "lesson" ? onNext : onDone);
  const title =
    end === "read" ? m.endOfLesson : end === "course" ? m.courseFinished(course) : m.finished;
  return (
    <div
      ref={page}
      className="mx-auto grid w-full max-w-md content-center justify-items-center gap-3 py-12 text-center"
    >
      <Heading level={1} variant="display">
        {title}
      </Heading>
      {end === "read" && <Text tone="muted">{m.readAgain}</Text>}
      {end !== "read" && joined > 0 && <Text>{m.joined(joined)}</Text>}
      <div className="mt-2 flex flex-wrap justify-center gap-2">
        {onNext && end === "lesson" && (
          <Button variant="primary" onClick={onNext}>
            {m.nextLesson}
            <Key>{messages.keys.enter}</Key>
          </Button>
        )}
        <Button variant={onNext && end === "lesson" ? "secondary" : "primary"} onClick={onDone}>
          {m.done}
          {!(onNext && end === "lesson") && <Key>{messages.keys.enter}</Key>}
        </Button>
      </div>
    </div>
  );
}
