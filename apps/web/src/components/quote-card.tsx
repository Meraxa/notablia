import { BookOpen, Mic } from "lucide-react";
import { ClipButton } from "@/components/clip-button";
import { ExternalLink } from "@/components/external-link";
import { Heading } from "@/components/heading";
import { LearningCard } from "@/components/learning-card";
import { httpsHref, Markdown } from "@/components/markdown";
import { Notice } from "@/components/notice";
import { Text } from "@/components/text";
import { Outcome } from "@/components/word-card";
import type { QuoteContent as QuoteContentRead } from "@/kinds";
import type { QuoteQuestion } from "@/kinds/quote/questions";
import type { Clip } from "@/lib/sound";
import { messages } from "@/messages/en";

/** The IDs of a quote's parts on its card. */
interface QuoteIds {
  outcome: string;
  text: string;
  work: string;
}

type QuoteContentProps = Pick<QuoteContentRead, "work" | "note"> & {
  /** The quote, in Markdown (FEED-8). */
  text: string;
  /** Its key phrase, marked in the text once the user was asked for it (QUO-7). */
  marked?: string | null;
  /** Its clip; null while it has none on the device (QUO-11). */
  clip?: Clip | null;
  /** The IDs of its parts, which describe **Fine** after a question. */
  ids?: QuoteIds | undefined;
};

/** What a quote's card shows, as a session and a lesson hand it over. */
export type QuoteCardProps = QuoteContentProps & {
  /** The source's title, above the quote. */
  source: string;
  /** The page the quote comes from; shown only when it uses https (FEED-7). */
  url: string | null;
  /** How the question went that the card started with (QUO-7); null without one. */
  outcome?: { right: boolean; given: string | null; ask: QuoteQuestion["ask"] } | null;
  /** A note at the end of the card, such as that the answer couldn't be stored (DEV-15). */
  notice?: string | null;
};

/**
 * The quote in the content serif, with a gap where `gap` stands (QUO-6), or with
 * `marked` marked. While it `asks`, its links lose their addresses (QUO-4).
 */
export function QuoteText({
  children,
  asks = false,
  gap,
  marked,
}: {
  children: string;
  asks?: boolean;
  gap?: string;
  marked?: string | null;
}) {
  return (
    <blockquote className="border-l-4 border-accent pl-4 text-xl">
      <Markdown hide={asks ? [] : undefined} gap={gap} mark={marked}>
        {children}
      </Markdown>
    </blockquote>
  );
}

/** The book or podcast a quote is from, with its author. */
export function QuoteWork({ type, title, author }: QuoteContentRead["work"]) {
  const Icon = type === "book" ? BookOpen : Mic;
  return (
    <div className="flex items-start gap-2">
      <Icon aria-hidden="true" className="mt-1 size-5 shrink-0 text-muted" />
      <p className="grid wrap-anywhere">
        <span>
          <span className="sr-only">{messages.session.workType[type]} </span>
          <cite className="font-semibold text-foreground not-italic">{title}</cite>
        </span>
        {/* Screen readers read "… Psychology William James"; the grid hides the space. */}{" "}
        {author && <span className="text-muted">{author}</span>}
      </p>
    </div>
  );
}

/**
 * A quote's content, as on its card and in a search result: the quote in the
 * content serif, its clip, the book or podcast it comes from with its author,
 * and the author's note.
 */
export function QuoteContent({ text, work, note, marked, clip = null, ids }: QuoteContentProps) {
  return (
    <>
      <div id={ids?.text}>
        <QuoteText marked={marked}>{text}</QuoteText>
      </div>
      {clip && (
        // Its name changes while it plays, which nobody needs to hear over the clip.
        <div aria-live="off" className="grid">
          <ClipButton {...clip} />
        </div>
      )}
      <div id={ids?.work}>
        <QuoteWork {...work} />
      </div>
      {note && (
        <div className="grid gap-2 border-t border-line pt-3">
          <Text tone="muted" size="sm">
            {messages.session.yourNote}
          </Text>
          <Markdown>{note}</Markdown>
        </div>
      )}
    </>
  );
}

/**
 * A quote to read again (RES-6), built on `LearningCard`: the source, the quote in the
 * content serif, its clip, the book or podcast it comes from, the author's note and
 * **Open in source**. After a question, how it went stands above it (QUO-7).
 */
export function QuoteCard({
  source,
  url,
  outcome = null,
  notice = null,
  ...content
}: QuoteCardProps) {
  const m = messages.session;
  const href = url ? httpsHref(url) : null;
  return (
    <LearningCard>
      <div aria-live="polite" className="grid gap-4">
        <Text tone="muted" size="sm">
          {source}
        </Text>
        <Heading level={1} hidden>
          {m.quote}
        </Heading>
        {outcome && (
          <div id={content.ids?.outcome}>
            <Outcome right={outcome.right} typed={outcome.given} chosen={outcome.ask === "work"} />
          </div>
        )}
        <QuoteContent {...content} />
        {href && <ExternalLink href={href}>{m.openInSource}</ExternalLink>}
      </div>
      {notice && <Notice>{notice}</Notice>}
    </LearningCard>
  );
}
