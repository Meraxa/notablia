import { ExternalLink } from "@/components/external-link";
import { httpsHref, Markdown } from "@/components/markdown";
import { QuoteContent } from "@/components/quote-card";
import { Text } from "@/components/text";
import { Button } from "@/components/ui/button";
import { Disclosure } from "@/components/ui/disclosure";
import type { ShownContent } from "@/kinds";
import { messages } from "@/messages/en";

type SearchResultProps = {
  /** A concept's term, or the first words of a quote. */
  headline: string;
  /** The source's title. */
  source: string;
  policy: "memorize" | "resurface" | "reference" | "study";
  /** What the result shows opened: a concept's explanation, a quote, or a lesson's unit. */
  content: ShownContent;
  /** One line on where the item stands (SEARCH-13). */
  status: string;
  /** The page the item comes from; shown only when it uses https (FEED-7). */
  url: string | null;
  /** Opens a lesson that is finished or next (SEARCH-11, CRS-11); null otherwise. */
  onOpenLesson?: (() => void) | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

/**
 * A search result (SEARCH-11), built on `Disclosure`: its headline, source and
 * policy, and, opened in place, its content as on its card, its status and
 * **Open in source**. A lesson shows its unit and status instead of its steps,
 * with **Open lesson** where it can be opened.
 */
export function SearchResult({
  headline,
  source,
  policy,
  content,
  status,
  url,
  onOpenLesson = null,
  open,
  onOpenChange,
}: SearchResultProps) {
  const href = url ? httpsHref(url) : null;
  return (
    <Disclosure
      open={open}
      onOpenChange={onOpenChange}
      summary={
        <>
          <span className="truncate font-content font-semibold text-foreground">{headline}</span>
          <span className="truncate text-sm text-muted">
            {messages.search.detail(source, policy)}
          </span>
        </>
      }
    >
      {content.kind === "concept" && <Markdown>{content.body}</Markdown>}
      {content.kind === "quote" && (
        <QuoteContent text={content.text} work={content.work} note={content.note} />
      )}
      {content.kind === "lesson" && content.unit && <Text>{content.unit}</Text>}
      <Text tone="muted" size="sm">
        {status}
      </Text>
      {onOpenLesson && <Button onClick={onOpenLesson}>{messages.search.openLesson}</Button>}
      {href && <ExternalLink href={href}>{messages.session.openInSource}</ExternalLink>}
    </Disclosure>
  );
}
