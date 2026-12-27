import { Card } from "@/components/card";
import { CommandText } from "@/components/command-text";
import { ExternalLink } from "@/components/external-link";
import { Heading } from "@/components/heading";
import { httpsHref, Markdown } from "@/components/markdown";
import { NoteContent } from "@/components/note-content";
import { Notice } from "@/components/notice";
import { Text } from "@/components/text";
import { Outcome } from "@/components/word-card";
import type { NoteShown } from "@/kinds";
import type { LoadedPicture } from "@/lib/pictures";
import { messages } from "@/messages/en";

export type NoteFaceProps = {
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
  /** The ID of the part that asks, which describes **Show answer** or the field to type in. */
  promptId?: string | undefined;
};

/**
 * What the card of an item from notes shows, on `FlipCard` and `AnswerCard`: the
 * source and what asks, and once turned over, its headline with its content
 * and **Open in source** (EX-3). A concept to be named asks with its
 * explanation, without its names (EX-5). Screen readers announce both as
 * they appear.
 */
export function NoteFace({
  source,
  headline,
  content,
  picture = null,
  url,
  revealed,
  promptId,
  naming = false,
  right = false,
  typed = null,
}: NoteFaceProps & {
  /** The answer is typed: a concept asks with its explanation instead of its term. */
  naming?: boolean;
  /** The typed answer was right (EX-8). */
  right?: boolean;
  /** An answer that differs, which the user rates (EX-8). */
  typed?: string | null;
}) {
  const m = messages.note;
  const href = url ? httpsHref(url) : null;
  const explains = naming && !revealed && content.kind === "concept";
  return (
    <div aria-live="polite" className="grid gap-3">
      <div id={promptId} className="grid gap-3">
        <Text tone="muted" size="sm">
          {source}
        </Text>
        <Heading level={1} variant="display" hidden={explains}>
          {explains ? m.nameTheConcept : headline}
        </Heading>
        {explains && <Markdown hide={[headline, ...content.accept]}>{content.body}</Markdown>}
      </div>
      {revealed && (
        <div className="grid gap-3 border-t border-line pt-3">
          {right && <Outcome right typed={null} />}
          {typed !== null && (
            <div className="grid gap-1">
              <Text tone="muted" size="sm">
                {m.youTyped}
              </Text>
              {content.kind === "command" ? (
                <CommandText>{typed}</CommandText>
              ) : (
                <p className="font-content text-foreground wrap-anywhere">{typed}</p>
              )}
              <Text tone="muted" size="sm">
                {m.sameOrNot}
              </Text>
            </div>
          )}
          <NoteContent content={content} picture={picture} />
          {href && <ExternalLink href={href}>{messages.session.openInSource}</ExternalLink>}
        </div>
      )}
    </div>
  );
}

/**
 * The flip card of an item from notes (EX-3): its headline to recall from and,
 * once turned over, its content and **Open in source**. It fills the height it
 * is given.
 */
export function FlipCard({
  notice = null,
  ...face
}: NoteFaceProps & {
  /** A note at the end of the card, such as that the answer couldn't be stored (DEV-15). */
  notice?: string | null;
}) {
  return (
    <Card className="flex-1 content-start gap-3 px-5 py-6">
      <NoteFace {...face} />
      {notice && <Notice>{notice}</Notice>}
    </Card>
  );
}
