import { ExternalLink } from "@/components/external-link";
import { httpsHref, Markdown } from "@/components/markdown";
import { QuoteContent } from "@/components/quote-card";
import { Text } from "@/components/text";
import { Disclosure } from "@/components/ui/disclosure";
import { messages } from "@/messages/en";

/** What an opened result shows: a concept's explanation, or a quote. */
export type ResultContent =
  | { kind: "concept"; body: string }
  | {
      kind: "quote";
      text: string;
      work: { type: "book" | "podcast"; title: string; author: string | null };
      note: string | null;
    };

type SearchResultProps = {
  /** A concept's term, or the first words of a quote. */
  headline: string;
  /** The source's title. */
  source: string;
  policy: "memorize" | "resurface" | "reference";
  content: ResultContent;
  /** One line on where the item stands (SEARCH-13). */
  status: string;
  /** The page the item comes from; shown only when it uses https (FEED-7). */
  url: string | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

/**
 * A search result (SEARCH-11), built on `Disclosure`: its headline, source and
 * policy, and, opened in place, its content as on its card, its status and
 * **Open in source**.
 */
export function SearchResult({
  headline,
  source,
  policy,
  content,
  status,
  url,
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
      {content.kind === "concept" ? (
        <Markdown>{content.body}</Markdown>
      ) : (
        <QuoteContent text={content.text} work={content.work} note={content.note} />
      )}
      <Text tone="muted" size="sm">
        {status}
      </Text>
      {href && <ExternalLink href={href}>{messages.session.openInSource}</ExternalLink>}
    </Disclosure>
  );
}
