import { Card } from "@/components/card";
import { Heading } from "@/components/heading";
import { List, ListRowButton } from "@/components/list";
import { Notice } from "@/components/notice";
import { Screen } from "@/components/screen";
import { Text } from "@/components/text";
import { Button } from "@/components/ui/button";
import type { StartSource } from "@/lib/start";
import { messages } from "@/messages/en";

type SourcesProps = {
  /** In the order they were added. */
  sources: readonly StartSource[];
  /** A note about what just happened, such as a removed source (SRC-23). */
  notice?: string | null;
  onOpenSource: (feedId: string) => void;
  onAddSample: () => void;
  onAddSource: () => void;
};

/**
 * The Sources screen: the user's sources in the order they were added, each
 * with its number of items and whether it is paused, opening its screen
 * (SRC-20), and **Add a source** (SRC-9). Without sources it offers the
 * sample feed too (SRC-10).
 */
export function Sources({ sources, notice, onOpenSource, onAddSample, onAddSource }: SourcesProps) {
  const m = messages.sources;
  return (
    <Screen title={messages.nav.sources}>
      {notice && <Notice>{notice}</Notice>}
      <Card>
        <Heading hidden>{m.yourSources}</Heading>
        {sources.length > 0 ? (
          <List>
            {sources.map((source) => (
              <ListRowButton
                key={source.feedId}
                title={source.title}
                detail={m.detail(source.itemCount, source.paused, source.update !== null)}
                onSelect={() => onOpenSource(source.feedId)}
              />
            ))}
          </List>
        ) : (
          <>
            <Text tone="muted">{m.empty}</Text>
            <Button variant="primary" className="w-full" onClick={onAddSample}>
              {m.addSample}
            </Button>
          </>
        )}
        <Button className="w-full" onClick={onAddSource}>
          {m.addSource}
        </Button>
      </Card>
    </Screen>
  );
}
