import { Card } from "@/components/card";
import { Heading } from "@/components/heading";
import { List, ListRowButton } from "@/components/list";
import { Notice } from "@/components/notice";
import { Screen } from "@/components/screen";
import { Text } from "@/components/text";
import { Button } from "@/components/ui/button";
import type { WaitingSourceRow } from "@/lib/db";
import type { StartSource } from "@/lib/start";
import { messages } from "@/messages/en";

type SourcesProps = {
  /** In the order they were added. */
  sources: readonly StartSource[];
  /** The new sources from agents that wait to be added, newest first (HOST-18). */
  waiting: readonly WaitingSourceRow[];
  /** A note about what just happened, such as a removed source (SRC-23). */
  notice?: string | null;
  onOpenSource: (feedId: string) => void;
  /** Opens a new source's preview (HOST-20). */
  onOpenWaiting: (feedId: string) => void;
  onAddSource: () => void;
};

/**
 * The Sources screen: the user's sources in the order they were added, each
 * with its number of items and whether it is paused, opening its screen
 * (SRC-20), and **Add a source** (SRC-9), where notablia's own feeds are
 * listed (CF-7). Above them, the new sources from agents that wait, each
 * opening its preview (HOST-18).
 */
export function Sources({
  sources,
  waiting,
  notice,
  onOpenSource,
  onOpenWaiting,
  onAddSource,
}: SourcesProps) {
  const m = messages.sources;
  return (
    <Screen title={messages.nav.sources}>
      {notice && <Notice>{notice}</Notice>}
      {waiting.length > 0 && (
        <Card>
          <Heading variant="section">{m.newFromAgent}</Heading>
          <List>
            {waiting.map((source) => (
              <ListRowButton
                key={source.feedId}
                title={source.title}
                detail={m.items(source.itemCount)}
                onSelect={() => onOpenWaiting(source.feedId)}
              />
            ))}
          </List>
        </Card>
      )}
      <Card>
        <Heading hidden>{m.yourSources}</Heading>
        {sources.length > 0 ? (
          <List>
            {sources.map((source) => (
              <ListRowButton
                key={source.feedId}
                title={source.title}
                detail={m.detail(source.itemCount, source.paused, source.update !== null)}
                description={
                  source.lessons
                    ? m.lessons(source.lessons.finished, source.lessons.total)
                    : undefined
                }
                onSelect={() => onOpenSource(source.feedId)}
              />
            ))}
          </List>
        ) : (
          <Text tone="muted">{m.empty}</Text>
        )}
        <Button className="w-full" onClick={onAddSource}>
          {m.addSource}
        </Button>
      </Card>
    </Screen>
  );
}
