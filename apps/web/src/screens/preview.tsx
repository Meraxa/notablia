import { Card } from "@/components/card";
import { ExternalLink } from "@/components/external-link";
import { Heading } from "@/components/heading";
import { Notice } from "@/components/notice";
import { Screen } from "@/components/screen";
import { Text } from "@/components/text";
import { Button } from "@/components/ui/button";
import type { SourcePreview } from "@/lib/sources";
import { messages } from "@/messages/en";

export type PreviewState =
  | { kind: "loading" }
  | { kind: "failed"; message: string }
  | { kind: "ready"; preview: SourcePreview };

type PreviewProps = {
  state: PreviewState;
  /** The subscription is being added. */
  adding: boolean;
  /** Why adding failed. */
  error: string | null;
  onAdd: () => void;
  onBack: () => void;
};

/** A homepage's host name, for a link that uses https only (FEED-7); null otherwise. */
function homepageHost(homepage: string | null): string | null {
  if (!homepage) return null;
  try {
    const url = new URL(homepage);
    return url.protocol === "https:" ? url.hostname : null;
  } catch {
    return null;
  }
}

/**
 * The preview of a feed before it is added (SRC-6): its title, author,
 * number of items and homepage, and **Add**, or a note and only **Back**
 * when the user already has it (SRC-8).
 */
export function Preview({ state, adding, error, onAdd, onBack }: PreviewProps) {
  const m = messages.preview;
  const preview = state.kind === "ready" ? state.preview : null;
  const host = homepageHost(preview?.homepage ?? null);
  return (
    <Screen title={messages.addSource.title} onBack={onBack}>
      <Card>
        {/* Screen readers announce the feed or the problem once the check is done. */}
        <div aria-live="polite" className="grid gap-4">
          {state.kind === "loading" && <Text tone="muted">{m.loading}</Text>}
          {state.kind === "failed" && <Notice>{state.message}</Notice>}
          {preview && (
            <>
              <Text tone="muted" size="sm">
                {preview.url}
              </Text>
              <Heading variant="title">{preview.title}</Heading>
              {preview.author && <Text>{m.by(preview.author)}</Text>}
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
              {preview.alreadySubscribed && <Notice>{m.alreadyHave}</Notice>}
              {error && <Notice>{error}</Notice>}
            </>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          <Button className="flex-1" onClick={onBack}>
            {m.back}
          </Button>
          {preview && !preview.alreadySubscribed && (
            <Button variant="primary" className="flex-1" onClick={onAdd} disabled={adding}>
              {adding ? m.adding : m.add}
            </Button>
          )}
        </div>
      </Card>
    </Screen>
  );
}
