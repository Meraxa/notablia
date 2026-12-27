import { Card } from "@/components/card";
import { ExternalLink } from "@/components/external-link";
import { FileField } from "@/components/file-field";
import { Heading } from "@/components/heading";
import { List, ListRowButton } from "@/components/list";
import { Notice } from "@/components/notice";
import { Screen } from "@/components/screen";
import { Text } from "@/components/text";
import { TextField } from "@/components/text-field";
import { Button } from "@/components/ui/button";
import type { CatalogFeed } from "@/lib/catalog";
import { FEED_FILE_TYPES } from "@/lib/sources";
import { messages } from "@/messages/en";

type AddSourceProps = {
  url: string;
  onUrlChange: (url: string) => void;
  onCheck: () => void;
  /** **Back** to what it opened from in the panel (HOME-4); undefined when it opened from the page. */
  onBack: (() => void) | undefined;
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
  /** Sends the chosen file for its preview (HOST-2). */
  onFile: (file: File) => void;
  /** A chosen file is being checked. */
  checkingFile: boolean;
  /** Why the last file couldn't be used (HOST-2, HOST-4). */
  fileError: string | null;
};

/** Where the guide says how to get a file from an agent (HOST-1). */
const WRITE_WITH_YOUR_AGENT = "https://docs.notablia.dev/guide/authors/write-with-your-agent/";

/**
 * The Add something to learn panel: a feed address and Check, which opens the preview,
 * then **From a file** with Choose a file (HOST-1), and the feeds from
 * notablia, each opening its preview (CF-4 to CF-6).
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
  onFile,
  checkingFile,
  fileError,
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
            if (!checking) onCheck();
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
          {/* Busy with its own check, it keeps the focus (aria-disabled); the other check disables it. */}
          <Button
            type="submit"
            variant="primary"
            className="w-full"
            disabled={offline || checkingFile}
            aria-disabled={checking || undefined}
          >
            {checking ? m.checking : m.check}
          </Button>
        </form>
      </Card>
      <Card>
        <div className="grid gap-1">
          <Heading variant="section">{m.fromFile}</Heading>
          <FileField
            label={checkingFile ? m.checking : m.chooseFile}
            hint={m.fileHint}
            error={fileError}
            accept={FEED_FILE_TYPES}
            onFile={onFile}
            disabled={offline || checking}
            busy={checkingFile}
          />
        </div>
        <ExternalLink href={WRITE_WITH_YOUR_AGENT}>{m.fileHelp}</ExternalLink>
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
