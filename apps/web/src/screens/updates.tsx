import { Card } from "@/components/card";
import { Heading } from "@/components/heading";
import { Notice } from "@/components/notice";
import { Screen } from "@/components/screen";
import { Text } from "@/components/text";
import { Button } from "@/components/ui/button";
import type { StartSource } from "@/lib/start";
import { messages } from "@/messages/en";

type UpdatesProps = {
  /** The sources with an update, in the order they were added. */
  sources: readonly StartSource[];
  /** Without a connection, nothing can be updated (UPD-14). */
  offline: boolean;
  /** An update is on its way: the source's ID, "all", or null. */
  updating: string | null;
  /** A note about what just happened: a source that is up to date, or a failure (UPD-21). */
  notice: string | null;
  /** **Back** to what it opened from in the panel (HOME-4); undefined when it opened from the page. */
  onBack: (() => void) | undefined;
  onShowChanges: (feedId: string) => void;
  onUpdate: (feedId: string) => void;
  onUpdateAll: () => void;
  onClose: () => void;
};

/**
 * The updates in the panel, opened with **Review** in Today (UPD-21): each source
 * with an update, what it brings, its big changes, **Show changes** and
 * **Update**, and **Update all** with two or more. With none left, it says
 * everything is up to date.
 */
export function Updates({
  sources,
  offline,
  updating,
  notice,
  onBack,
  onShowChanges,
  onUpdate,
  onUpdateAll,
  onClose,
}: UpdatesProps) {
  const m = messages.updates;
  const busy = updating !== null;
  const whenFree = (action: () => void) => () => {
    if (!busy) action();
  };
  return (
    <Screen title={m.title} onBack={onBack}>
      {notice && <Notice>{notice}</Notice>}
      {sources.length >= 2 && (
        <Button
          variant="primary"
          className="w-full"
          disabled={offline}
          aria-disabled={busy || undefined}
          onClick={whenFree(onUpdateAll)}
        >
          {updating === "all" ? m.updating : m.updateAll}
        </Button>
      )}
      {sources.map((source) =>
        source.update ? (
          <Card key={source.feedId}>
            <Heading variant="title">{source.title}</Heading>
            <div className="grid gap-1">
              <Text>{m.counts(source.update)}</Text>
              {source.update.big > 0 && (
                <Text tone="muted" size="sm">
                  {m.big(source.update.big)}
                </Text>
              )}
            </div>
            <div className="flex flex-wrap gap-2">
              <Button
                className="flex-1"
                disabled={offline}
                onClick={whenFree(() => onShowChanges(source.feedId))}
              >
                {m.showChanges}
              </Button>
              <Button
                variant={sources.length >= 2 ? "secondary" : "primary"}
                className="flex-1"
                disabled={offline}
                aria-disabled={busy || undefined}
                onClick={whenFree(() => onUpdate(source.feedId))}
              >
                {updating === source.feedId ? m.updating : m.update}
              </Button>
            </div>
          </Card>
        ) : null,
      )}
      {sources.length === 0 && (
        <Card>
          <Text>{m.allUpToDate}</Text>
          <Button className="w-full" onClick={onClose}>
            {m.backToHome}
          </Button>
        </Card>
      )}
      {offline && sources.length > 0 && <Notice>{m.offline}</Notice>}
    </Screen>
  );
}
