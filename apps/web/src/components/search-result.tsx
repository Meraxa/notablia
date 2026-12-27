import { ExternalLink } from "@/components/external-link";
import { httpsHref, Markdown } from "@/components/markdown";
import { Picture } from "@/components/picture";
import { PlayButton } from "@/components/play-button";
import { QuoteContent } from "@/components/quote-card";
import { Text } from "@/components/text";
import { Button } from "@/components/ui/button";
import { Disclosure } from "@/components/ui/disclosure";
import { WordContent } from "@/components/word-card";
import type { ShownContent } from "@/kinds";
import type { LoadedPicture } from "@/lib/pictures";
import { messages } from "@/messages/en";

/** Where an item, or one direction of a word, stands. */
export interface StatusLine {
  /** Tells the lines of a result apart, even with the same text. */
  id: string;
  text: string;
}

type SearchResultProps = {
  /** A concept's term, a word, or the first words of a quote. */
  headline: string;
  /** The source's title. */
  source: string;
  policy: "memorize" | "resurface" | "reference" | "study";
  /** What the result shows opened: a concept's explanation, a word's translation, a quote, or a lesson's unit. */
  content: ShownContent;
  /** Where the item stands (SEARCH-13): one line, or one for each direction of a word. */
  status: readonly StatusLine[];
  /** The page the item comes from; shown only when it uses https (FEED-7). */
  url: string | null;
  /** Opens a lesson that is finished or next (SEARCH-11, CRS-11); null otherwise. */
  onOpenLesson?: (() => void) | null;
  /** Plays a word; null while it has no sound on the device (VOC-17). */
  onPlay?: (() => void) | null;
  /** The opened item's picture; undefined while it is read, null while it isn't on the device. */
  picture?: LoadedPicture | null | undefined;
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
  onPlay = null,
  picture,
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
          <span
            lang={content.kind === "vocab" ? content.word.language : undefined}
            className="truncate font-content font-semibold text-foreground"
          >
            {headline}
          </span>
          <span className="truncate text-sm text-muted">
            {messages.search.detail(source, policy)}
          </span>
        </>
      }
    >
      {content.kind === "concept" && content.image && (
        <Picture picture={picture} alt={content.image.alt} size="large" />
      )}
      {content.kind === "concept" && <Markdown>{content.body}</Markdown>}
      {content.kind === "vocab" && onPlay && (
        <PlayButton word={content.word.word} labelled onPlay={onPlay} />
      )}
      {content.kind === "vocab" && <WordContent word={content.word} picture={picture} />}
      {content.kind === "quote" && (
        <QuoteContent text={content.text} work={content.work} note={content.note} />
      )}
      {content.kind === "lesson" && content.unit && <Text>{content.unit}</Text>}
      <div>
        {status.map(({ id, text }) => (
          <Text key={id} tone="muted" size="sm">
            {text}
          </Text>
        ))}
      </div>
      {onOpenLesson && <Button onClick={onOpenLesson}>{messages.search.openLesson}</Button>}
      {href && <ExternalLink href={href}>{messages.session.openInSource}</ExternalLink>}
    </Disclosure>
  );
}
