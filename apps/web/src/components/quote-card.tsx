import { BookOpen, Mic } from "lucide-react";
import { Card } from "@/components/card";
import { ExternalLink } from "@/components/external-link";
import { Heading } from "@/components/heading";
import { httpsHref, Markdown } from "@/components/markdown";
import { Notice } from "@/components/notice";
import { Text } from "@/components/text";
import { messages } from "@/messages/en";

type QuoteContentProps = {
  /** The quote, in Markdown (FEED-8). */
  text: string;
  work: { type: "book" | "podcast"; title: string; author: string | null };
  /** The author's note, in Markdown; null without one. */
  note: string | null;
};

type QuoteCardProps = QuoteContentProps & {
  /** The source's title, above the quote. */
  source: string;
  /** The page the quote comes from; shown only when it uses https (FEED-7). */
  url: string | null;
  /** A note at the end of the card, such as that the answer couldn't be stored (DEV-15). */
  notice?: string | null;
};

/**
 * A quote's content, as on its card and in a search result: the quote in the
 * content serif, the book or podcast it comes from with its author, and the
 * author's note.
 */
export function QuoteContent({ text, work, note }: QuoteContentProps) {
  const m = messages.session;
  const Icon = work.type === "book" ? BookOpen : Mic;
  return (
    <>
      <blockquote className="border-l-4 border-accent pl-4 text-xl">
        <Markdown>{text}</Markdown>
      </blockquote>
      <div className="flex items-start gap-2">
        <Icon aria-hidden="true" className="mt-1 size-5 shrink-0 text-muted" />
        <p className="grid wrap-anywhere">
          <span>
            <span className="sr-only">{m.workType[work.type]} </span>
            <cite className="font-semibold text-foreground not-italic">{work.title}</cite>
          </span>
          {/* Screen readers read "… Psychology William James"; the grid hides the space. */}{" "}
          {work.author && <span className="text-muted">{work.author}</span>}
        </p>
      </div>
      {note && (
        <div className="grid gap-2 border-t border-line pt-3">
          <Text tone="muted" size="sm">
            {m.yourNote}
          </Text>
          <Markdown>{note}</Markdown>
        </div>
      )}
    </>
  );
}

/**
 * A quote to read again (RES-6), built on `Card`: the source, the quote in the
 * content serif, the book or podcast it comes from, the author's note and
 * **Open in source**. It fills the height it is given.
 */
export function QuoteCard({ source, text, work, note, url, notice = null }: QuoteCardProps) {
  const m = messages.session;
  const href = url ? httpsHref(url) : null;
  return (
    <Card className="flex-1 content-start gap-3 px-5 py-6">
      <div aria-live="polite" className="grid gap-4">
        <Text tone="muted" size="sm">
          {source}
        </Text>
        <Heading level={1} hidden>
          {m.quote}
        </Heading>
        <QuoteContent text={text} work={work} note={note} />
        {href && <ExternalLink href={href}>{m.openInSource}</ExternalLink>}
      </div>
      {notice && <Notice>{notice}</Notice>}
    </Card>
  );
}
