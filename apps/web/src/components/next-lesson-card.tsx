import { Heading } from "@/components/heading";
import { Text } from "@/components/text";
import { Button } from "@/components/ui/button";
import type { LoadedPicture } from "@/lib/pictures";
import { messages } from "@/messages/en";

type NextLessonCardProps = {
  course: string;
  title: string;
  number: number;
  lessons: number;
  /** The first lesson of the course: **Start** instead of **Continue**. */
  first: boolean;
  /** The first picture of the lesson; null without one, or while it isn't on the device. */
  picture: LoadedPicture | null;
  /** Today's new items are used up (CRS-15). */
  newUsedUp: boolean;
  /** No cards are left, so the lesson is the page's main action (CRS-16). */
  main: boolean;
  onOpen: () => void;
};

/** The next lesson of the course worked on last, beside **Your cards** (HOME-7, CRS-14 to CRS-16). */
export function NextLessonCard({
  course,
  title,
  number,
  lessons,
  first,
  picture,
  newUsedUp,
  main,
  onOpen,
}: NextLessonCardProps) {
  const m = messages.home;
  return (
    <section className="flex overflow-hidden rounded-lg border border-line bg-surface shadow-sm">
      {picture && (
        // It decorates the card; the lesson shows it with its description.
        <img
          src={picture.url}
          alt=""
          width={picture.width}
          height={picture.height}
          className="hidden w-2/5 shrink-0 object-cover lg:block"
        />
      )}
      <div className="flex flex-1 flex-col items-start gap-2 p-7">
        <Text tone="muted" size="sm" weight="semibold">
          {m.nextLesson(number, lessons)}
        </Text>
        <Heading variant="display">{title}</Heading>
        <Text tone="muted">{course}</Text>
        {newUsedUp && (
          <Text tone="muted" size="sm">
            {messages.today.newUsedUp}
          </Text>
        )}
        <div className="mt-auto pt-4">
          <Button variant={main ? "primary" : "secondary"} onClick={onOpen}>
            {first ? messages.lessons.start : messages.lessons.continue}
          </Button>
        </div>
      </div>
    </section>
  );
}
