import { Card } from "@/components/card";
import { Heading } from "@/components/heading";
import { List, ListRowButton } from "@/components/list";
import { Notice } from "@/components/notice";
import { Screen } from "@/components/screen";
import { Text } from "@/components/text";
import { TextField } from "@/components/text-field";
import { Button } from "@/components/ui/button";
import type { CatalogFeed } from "@/lib/catalog";
import { messages } from "@/messages/en";

type AddSourceProps = {
  url: string;
  onUrlChange: (url: string) => void;
  onCheck: () => void;
  onBack: () => void;
  /** A preview is being loaded. */
  checking: boolean;
  /** Why the last check failed (SRC-12 to SRC-19); the field keeps what was entered. */
  error: string | null;
  /** Without a connection, Check and the catalog are disabled (SRC-11, CF-6). */
  offline: boolean;
  /** notablia's common feeds, ordered by title (CF-3). */
  catalog: readonly CatalogFeed[];
  /** The addresses of the user's sources, to mark a common feed "Added" (CF-4). */
  subscribed: ReadonlySet<string>;
  /** Opens a common feed's preview at once (CF-5). */
  onOpenFeed: (url: string) => void;
};

/**
 * The Add a source screen: a feed address and Check, which opens the preview,
 * and below it the feeds from notablia, each opening its preview (CF-4 to CF-6).
 */
export function AddSource({
  url,
  onUrlChange,
  onCheck,
  onBack,
  checking,
  error,
  offline,
  catalog,
  subscribed,
  onOpenFeed,
}: AddSourceProps) {
  const m = messages.addSource;
  return (
    <Screen title={m.title} onBack={onBack}>
      <Card>
        <form
          className="grid gap-4"
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            onCheck();
          }}
        >
          {offline && <Notice>{m.offline}</Notice>}
          <TextField
            label={m.feedAddress}
            hint={m.hint}
            type="url"
            inputMode="url"
            autoComplete="url"
            placeholder={m.placeholder}
            value={url}
            onChange={(event) => onUrlChange(event.target.value)}
            error={error}
          />
          <Button type="submit" variant="primary" className="w-full" disabled={offline || checking}>
            {checking ? m.checking : m.check}
          </Button>
        </form>
      </Card>
      {catalog.length > 0 && (
        <Card>
          <div className="grid gap-1">
            <Heading variant="section">{m.catalog}</Heading>
            <Text tone="muted" size="sm">
              {m.catalogIntro}
            </Text>
          </div>
          <List>
            {catalog.map((feed) => (
              <ListRowButton
                key={feed.url}
                title={feed.title}
                description={feed.description}
                detail={subscribed.has(feed.url) ? m.added : messages.sources.items(feed.itemCount)}
                disabled={offline}
                onSelect={() => onOpenFeed(feed.url)}
              />
            ))}
          </List>
        </Card>
      )}
    </Screen>
  );
}
