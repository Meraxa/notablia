import { Card } from "@/components/card";
import { Heading } from "@/components/heading";
import { Notice } from "@/components/notice";
import { Screen } from "@/components/screen";
import { Stat } from "@/components/stat";
import { Text } from "@/components/text";
import { Button } from "@/components/ui/button";
import type { Problem } from "@/lib/failures";
import type { StartData } from "@/lib/start";
import { messages } from "@/messages/en";

type TodayProps = {
  data: StartData;
  /** What has failed for more than a day, above the counts (SYNC-14). */
  problem?: Problem | null;
  onAddSource: () => void;
  onLearn: () => void;
  /** Opens the Updates screen (UPD-21). */
  onReview: () => void;
  /** Puts off the updates on the line (UPD-20). */
  onLater: () => void;
  /** Opens the preview of the one new source on the line, or Sources with null for several (HOST-19). */
  onReviewNew: (feedId: string | null) => void;
  /** Puts off the line of new sources (HOST-19). */
  onLaterNew: () => void;
  /** Opens the course card's next lesson (CRS-14). */
  onOpenLesson: (feedId: string, itemId: string) => void;
};

/**
 * The Today screen, where the app opens. Without sources it offers
 * **Add a source**, where notablia's own feeds are listed (CF-7). With sources it counts what is
 * left today: cards to review, new items and, once the user has quotes,
 * today's quotes, with **Learn**; or that nothing is left, whether every
 * source is paused (SRC-26), and when the next review comes (SCH-8). Below
 * it, the course worked on last, with its next lesson (CRS-14 to CRS-16),
 * a line naming the new sources from agents that wait (HOST-19), and one
 * naming the sources with updates, each with **Review** and **Later**
 * (UPD-19, UPD-20). When saving or updating has failed for more than a day,
 * it says so first (SYNC-14).
 */
export function Today({
  data,
  problem = null,
  onAddSource,
  onLearn,
  onReview,
  onLater,
  onReviewNew,
  onLaterNew,
  onOpenLesson,
}: TodayProps) {
  const m = messages.today;
  const failing = problem && (
    <Notice>
      {problem.what === "saving"
        ? m.savingFails(problem.since, problem.count)
        : m.sourcesFail(problem.since)}
    </Notice>
  );
  const fresh = data.waiting.filter((source) => !source.putOff);
  // Below the Learn card and the course card, above the line of updates (HOST-19).
  const newSources = fresh.length > 0 && (
    <Card>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <div className="flex-1">
          <Text>{m.newSources(fresh.map((source) => source.title))}</Text>
        </div>
        <div className="flex gap-2">
          <Button onClick={() => onReviewNew(fresh.length === 1 ? fresh[0].feedId : null)}>
            {m.review}
          </Button>
          <Button onClick={onLaterNew}>{m.later}</Button>
        </div>
      </div>
    </Card>
  );
  if (data.sources.length === 0) {
    return (
      <Screen wordmark>
        <Card>
          {failing}
          <Heading variant="title">{m.empty}</Heading>
          <Text>{m.emptyBody}</Text>
          <Button variant="primary" className="w-full" onClick={onAddSource}>
            {m.addSource}
          </Button>
        </Card>
        {newSources}
      </Screen>
    );
  }
  const nothingLeft = data.due + data.newToday + (data.quotes ?? 0) === 0;
  const course = data.course;
  const next = course?.next ?? null;
  return (
    <Screen wordmark>
      <Card>
        {failing}
        <Heading hidden>{m.toLearn}</Heading>
        {nothingLeft ? (
          <div className="grid gap-1">
            <Text>{next ? m.noCards : m.nothingNow}</Text>
            {data.allPaused && <Text tone="muted">{m.allPaused}</Text>}
            {data.next && <Text tone="muted">{m.nextReview(data.next)}</Text>}
          </div>
        ) : (
          <>
            <div className="flex flex-wrap gap-x-6 gap-y-2">
              <Stat value={data.due} label={m.toReview} />
              <Stat value={data.newToday} label={m.new} />
              {data.quotes !== null && <Stat value={data.quotes} label={m.quotes(data.quotes)} />}
            </div>
            <Button variant="primary" className="w-full" onClick={onLearn}>
              {m.learn}
            </Button>
          </>
        )}
      </Card>
      {course && next && (
        <Card>
          <Heading variant="title">{course.title}</Heading>
          <div className="grid gap-1">
            <Text tone="muted" size="sm">
              {messages.lesson.which(next.number, course.lessons.length)}
            </Text>
            <Text>{next.title}</Text>
          </div>
          {data.newUsedUp && (
            <Text tone="muted" size="sm">
              {m.newUsedUp}
            </Text>
          )}
          {/* Learn stays the one main action while it shows (CRS-16). */}
          <Button
            variant={nothingLeft ? "primary" : "secondary"}
            className="w-full"
            onClick={() => onOpenLesson(course.feedId, next.itemId)}
          >
            {course.finished === 0 ? messages.lessons.start : messages.lessons.continue}
          </Button>
        </Card>
      )}
      {newSources}
      {/* Below the Learn card, so it never moves the counts or Learn (UPD-19). */}
      {data.updates.length > 0 && (
        <Card>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <div className="flex-1">
              <Text>{m.updates(data.updates)}</Text>
            </div>
            <div className="flex gap-2">
              <Button onClick={onReview}>{m.review}</Button>
              <Button onClick={onLater}>{m.later}</Button>
            </div>
          </div>
        </Card>
      )}
    </Screen>
  );
}
