import { Card } from "@/components/card";
import { Heading } from "@/components/heading";
import { Screen } from "@/components/screen";
import { Stat } from "@/components/stat";
import { Text } from "@/components/text";
import { Button } from "@/components/ui/button";
import type { StartData } from "@/lib/start";
import { messages } from "@/messages/en";

type TodayProps = {
  data: StartData;
  onAddSample: () => void;
  onAddSource: () => void;
  onLearn: () => void;
  /** Opens the Updates screen (UPD-21). */
  onReview: () => void;
  /** Puts off the updates on the line (UPD-20). */
  onLater: () => void;
};

/**
 * The Today screen, where the app opens. Without sources it offers the sample
 * feed and adding a source by URL (SRC-10). With sources it counts what is
 * left today: cards to review, new items and, once the user has quotes,
 * today's quotes, with **Learn**; or that nothing is left, whether every
 * source is paused (SRC-26), and when the next review comes (SCH-8). Below
 * it, a line names the sources with updates, with **Review** and **Later**
 * (UPD-19, UPD-20).
 */
export function Today({ data, onAddSample, onAddSource, onLearn, onReview, onLater }: TodayProps) {
  const m = messages.today;
  if (data.sources.length === 0) {
    return (
      <Screen wordmark>
        <Card>
          <Heading variant="title">{m.empty}</Heading>
          <Text>{m.emptyBody}</Text>
          <Button variant="primary" className="w-full" onClick={onAddSample}>
            {m.addSample}
          </Button>
          <Button className="w-full" onClick={onAddSource}>
            {m.addByUrl}
          </Button>
        </Card>
      </Screen>
    );
  }
  const nothingLeft = data.due + data.newToday + (data.quotes ?? 0) === 0;
  return (
    <Screen wordmark>
      <Card>
        <Heading hidden>{m.toLearn}</Heading>
        {nothingLeft ? (
          <div className="grid gap-1">
            <Text>{m.nothingNow}</Text>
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
