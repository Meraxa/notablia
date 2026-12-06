import { Card } from "@/components/card";
import { Heading } from "@/components/heading";
import { List, ListRow } from "@/components/list";
import { Screen } from "@/components/screen";
import { Stat } from "@/components/stat";
import { Text } from "@/components/text";
import { Button } from "@/components/ui/button";
import type { StartData } from "@/lib/start";
import { messages } from "@/messages/en";

type StartProps = {
  data: StartData;
  onAccount: () => void;
  onAddSample: () => void;
  onAddSource: () => void;
  /** Starts a session (SCH-9); null hides the Learn button. */
  onLearn: (() => void) | null;
};

/**
 * The start screen. Without sources it offers the sample feed and adding a
 * source by URL (SRC-10). With sources it shows what is due today (SCH-8)
 * and lists the sources in the order they were added (SRC-9).
 */
export function Start({ data, onAccount, onAddSample, onAddSource, onLearn }: StartProps) {
  const m = messages.start;
  if (data.sources.length === 0) {
    return (
      <Screen onAccount={onAccount}>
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
  const nothingLeft = data.due + data.newToday === 0;
  return (
    <Screen onAccount={onAccount}>
      <Card>
        <Heading hidden>{m.toLearn}</Heading>
        {nothingLeft ? (
          <div className="grid gap-1">
            <Text>{m.nothingNow}</Text>
            {data.next && <Text tone="muted">{m.nextReview(data.next)}</Text>}
          </div>
        ) : (
          <>
            <div className="flex gap-6">
              <Stat value={data.due} label={m.toReview} />
              <Stat value={data.newToday} label={m.new} />
            </div>
            {onLearn && (
              <Button variant="primary" className="w-full" onClick={onLearn}>
                {m.learn}
              </Button>
            )}
          </>
        )}
      </Card>
      <Card>
        <Heading>{m.yourSources}</Heading>
        <List>
          {data.sources.map((source) => (
            <ListRow key={source.feedId} title={source.title} detail={m.items(source.itemCount)} />
          ))}
        </List>
        <Button className="w-full" onClick={onAddSource}>
          {m.addSource}
        </Button>
      </Card>
    </Screen>
  );
}
