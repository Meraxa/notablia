import { Card } from "@/components/card";
import { ExternalLink } from "@/components/external-link";
import { Heading } from "@/components/heading";
import { httpsHref, Markdown } from "@/components/markdown";
import { Notice } from "@/components/notice";
import { Picture } from "@/components/picture";
import { Text } from "@/components/text";
import type { LoadedPicture } from "@/lib/pictures";
import { messages } from "@/messages/en";

type FlipCardProps = {
  /** The source's title, above the term. */
  source: string;
  term: string;
  /** The explanation, in Markdown (FEED-8). */
  body: string;
  /** The explanation's picture, or its description while it isn't on the device (MEDIA-10). */
  image?: { picture: LoadedPicture | null; alt: string } | null;
  /** The page the item comes from; shown only when it uses https (FEED-7). */
  url: string | null;
  /** Whether the card is turned over and shows the explanation. */
  revealed: boolean;
  /** The ID of the part that asks, which describes **Show answer**. */
  promptId?: string | undefined;
  /** A note at the end of the card, such as that the answer couldn't be stored (DEV-15). */
  notice?: string | null;
};

/**
 * A flip card: the term to recall and, once turned over, its explanation, with
 * its picture above it if it has one, and **Open in source**. It fills the height it is given. Screen readers
 * announce a new term and the explanation as they appear.
 */
export function FlipCard({
  source,
  term,
  body,
  image = null,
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
            {term}
          </Heading>
        </div>
        {revealed && (
          <div className="grid gap-3 border-t border-line pt-3">
            {image && <Picture {...image} size="large" />}
            <Markdown>{body}</Markdown>
            {href && <ExternalLink href={href}>{messages.session.openInSource}</ExternalLink>}
          </div>
        )}
      </div>
      {notice && <Notice>{notice}</Notice>}
    </Card>
  );
}
