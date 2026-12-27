import { Card } from "@/components/card";
import { ExternalLink } from "@/components/external-link";
import { Heading } from "@/components/heading";
import { httpsHref } from "@/components/markdown";
import { NoteContent } from "@/components/note-content";
import { Notice } from "@/components/notice";
import { Text } from "@/components/text";
import type { NoteShown } from "@/kinds";
import type { LoadedPicture } from "@/lib/pictures";
import { messages } from "@/messages/en";

type FlipCardProps = {
  /** The source's title, above the headline. */
  source: string;
  /** What asks: a concept's term, a command's task, or the title of a list or a comparison (EX-3). */
  headline: string;
  /** What it adds when it is turned over, such as a concept's explanation. */
  content: NoteShown;
  /** A concept's picture; null while it has none on the device (MEDIA-10). */
  picture?: LoadedPicture | null;
  /** The page the item comes from; shown only when it uses https (FEED-7). */
  url: string | null;
  /** Whether the card is turned over and shows its content. */
  revealed: boolean;
  /** The ID of the part that asks, which describes **Show answer**. */
  promptId?: string | undefined;
  /** A note at the end of the card, such as that the answer couldn't be stored (DEV-15). */
  notice?: string | null;
};

/**
 * The flip card of an item from notes (EX-3): its headline to recall from and,
 * once turned over, its content and **Open in source**. It fills the height it
 * is given. Screen readers announce a new headline and the content as they appear.
 */
export function FlipCard({
  source,
  headline,
  content,
  picture = null,
  url,
  revealed,
  promptId,
  notice = null,
}: FlipCardProps) {
  const href = url ? httpsHref(url) : null;
  return (
    <Card className="flex-1 content-start gap-3 px-5 py-6">
      <div aria-live="polite" className="grid gap-3">
        <div id={promptId} className="grid gap-3">
          <Text tone="muted" size="sm">
            {source}
          </Text>
          <Heading level={1} variant="display">
            {headline}
          </Heading>
        </div>
        {revealed && (
          <div className="grid gap-3 border-t border-line pt-3">
            <NoteContent content={content} picture={picture} />
            {href && <ExternalLink href={href}>{messages.session.openInSource}</ExternalLink>}
          </div>
        )}
      </div>
      {notice && <Notice>{notice}</Notice>}
    </Card>
  );
}
