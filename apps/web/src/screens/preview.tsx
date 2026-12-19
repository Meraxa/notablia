import { Card } from "@/components/card";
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
  /** A file's preview shows the file's name where an address would be (HOST-2). */
  | { kind: "ready"; preview: SourcePreview; fileName?: string };

type PreviewProps = {
  state: PreviewState;
  /** The subscription is being added. */
  adding: boolean;
  /** Why adding failed. */
  error: string | null;
  onAdd: () => void;
  onBack: () => void;
};

/**
 * The preview of a feed before it is added (SRC-6): its title, author,
 * description, number of items, homepage, license and credits, and **Add**, or a note and only **Back**
 * when the user already has it (SRC-8).
 */
export function Preview({ state, adding, error, onAdd, onBack }: PreviewProps) {
  const m = messages.preview;
  const preview = state.kind === "ready" ? state.preview : null;
  const origin = state.kind === "ready" ? (state.preview.url ?? state.fileName) : undefined;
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
