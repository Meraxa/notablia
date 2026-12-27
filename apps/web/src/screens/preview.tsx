import { useState } from "react";
import { Card } from "@/components/card";
import { DiscardDialog } from "@/components/discard-dialog";
import { ExternalLink } from "@/components/external-link";
import { Heading } from "@/components/heading";
import { Notice } from "@/components/notice";
import { Screen } from "@/components/screen";
import { SourceCredits } from "@/components/source-credits";
import { Text } from "@/components/text";
import { Button } from "@/components/ui/button";
import { homepageHost, type SourcePreview } from "@/lib/sources";
import { messages } from "@/messages/en";

export type PreviewState =
  | { kind: "loading" }
  | { kind: "failed"; message: string }
  /**
   * What stands where an address would: a file's name (HOST-2), or who wrote
   * a new source and when (HOST-20).
   */
  | { kind: "ready"; preview: SourcePreview; origin?: string };

type PreviewProps = {
  state: PreviewState;
  /** The subscription is being added. */
  adding: boolean;
  /** Why adding or discarding failed. */
  error: string | null;
  onAdd: () => void;
  /** Leaves the preview: back to what it opened from in the panel, or to the page. */
  onBack: () => void;
  /** It opened from another content of the panel, so its header has **Back** (HOME-4). */
  opened: boolean;
  /**
   * For a new source from an agent (HOST-20, HOST-21): **Discard**, which
   * asks first, stands where **Back** would.
   */
  onDiscard?: () => void;
  /** The new source is being discarded. */
  discarding?: boolean;
  /** Without a connection, **Add** and **Discard** are disabled (SRC-11). */
  offline?: boolean;
};

/**
 * The preview of a feed before it is added (SRC-6): its title, author,
 * description, number of items, homepage, license and credits, and **Add**, or a note and only **Back**
 * when the user already has it (SRC-8). A new source from an agent has
 * **Discard** and **Add** (HOST-20).
 */
export function Preview({
  state,
  adding,
  error,
  onAdd,
  onBack,
  opened,
  onDiscard,
  discarding = false,
  offline = false,
}: PreviewProps) {
  const m = messages.preview;
  const [asking, setAsking] = useState(false);
  const preview = state.kind === "ready" ? state.preview : null;
  const origin = state.kind === "ready" ? (state.preview.url ?? state.origin) : undefined;
  const host = homepageHost(preview?.homepage ?? null);
  const busy = adding || discarding;
  return (
    <Screen
      title={onDiscard ? m.newFromAgent : messages.addSource.title}
      onBack={opened ? onBack : undefined}
    >
      <Card>
        {/* Screen readers announce the feed or the problem once the check is done. */}
        <div aria-live="polite" className="grid gap-4">
          {state.kind === "loading" && <Text tone="muted">{m.loading}</Text>}
          {state.kind === "failed" && <Notice>{state.message}</Notice>}
          {preview && (
            <>
              <Text tone="muted" size="sm">
                {origin}
              </Text>
              <Heading variant="title">{preview.title}</Heading>
              {preview.author && <Text>{m.by(preview.author)}</Text>}
              {preview.description && <Text>{preview.description}</Text>}
              <div className="grid gap-1">
                <Text weight="semibold">
                  {m.items(preview.itemCount + preview.skippedCount, preview.policyCounts)}
                </Text>
                {preview.skippedCount > 0 && (
                  <Text tone="muted">{m.skipped(preview.skippedCount)}</Text>
                )}
              </div>
              {host && preview.homepage && (
                <ExternalLink href={preview.homepage}>{host}</ExternalLink>
              )}
              <SourceCredits license={preview.license} credits={preview.credits} />
              {preview.alreadySubscribed && <Notice>{m.alreadyHave}</Notice>}
              {offline && <Notice>{messages.addSource.offline}</Notice>}
              {error && <Notice>{error}</Notice>}
            </>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          {onDiscard ? (
            <Button className="flex-1" onClick={() => setAsking(true)} disabled={offline || busy}>
              {m.discard}
            </Button>
          ) : (
            <Button className="flex-1" onClick={onBack}>
              {opened ? m.back : messages.nav.close}
            </Button>
          )}
          {preview && !preview.alreadySubscribed && (
            <Button variant="primary" className="flex-1" onClick={onAdd} disabled={offline || busy}>
              {adding ? m.adding : m.add}
            </Button>
          )}
        </div>
      </Card>
      {onDiscard && preview && (
        <DiscardDialog
          open={asking}
          onOpenChange={setAsking}
          title={preview.title}
          onDiscard={onDiscard}
        />
      )}
    </Screen>
  );
}
