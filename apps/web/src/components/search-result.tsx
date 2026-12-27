import { ExternalLink } from "@/components/external-link";
import { Heading } from "@/components/heading";
import { httpsHref } from "@/components/markdown";
import { NoteContent } from "@/components/note-content";
import { PlayButton } from "@/components/play-button";
import { QuoteContent } from "@/components/quote-card";
import { Text } from "@/components/text";
import { Button } from "@/components/ui/button";
import { WordContent } from "@/components/word-card";
import { isNote, type ShownContent } from "@/kinds";
import type { LoadedPicture } from "@/lib/pictures";
import type { Clip } from "@/lib/sound";
import { messages } from "@/messages/en";

/** Where an item, or one direction of a word, stands. */
export interface StatusLine {
  /** Tells the lines of a result apart, even with the same text. */
  id: string;
  text: string;
}

type SearchResultProps = {
  /** A concept's term, a command's task, a word, or the first words of a quote. */
  headline: string;
  /** The source's title. */
  source: string;
  policy: "memorize" | "resurface" | "reference" | "study";
  /** What the result shows, such as a concept's explanation, a list's entries or a lesson's unit. */
  content: ShownContent;
  /** Where the item stands (SEARCH-13): one line, or one for each direction of a word. */
  status: readonly StatusLine[];
  /** The page the item comes from; shown only when it uses https (FEED-7). */
  url: string | null;
  /** Opens a lesson that is finished or next (SEARCH-11, CRS-11); null otherwise. */
  onOpenLesson?: (() => void) | null;
  /** Plays a word; null while it has no sound on the device (VOC-17). */
  onPlay?: (() => void) | null;
  /** A quote's clip; null while it has none on the device (QUO-9). */
  clip?: Clip | null;
  /** The item's picture; undefined while it is read, null while it isn't on the device. */
  picture?: LoadedPicture | null | undefined;
};

/**
 * The chosen search result (SEARCH-11), beside the list: its headline, source
 * and policy, its content as on its card, its status and **Open in source**.
 * A lesson shows its unit and status instead of its steps, with **Open
 * lesson** where it can be opened.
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
  clip = null,
  picture,
}: SearchResultProps) {
  const href = url ? httpsHref(url) : null;
  return (
    <article className="grid content-start gap-4">
      <div className="grid gap-1">
        <Text tone="muted" size="sm">
          {messages.search.detail(source, policy)}
        </Text>
        <Heading
          level={3}
          variant="title"
          id="search-result"
          lang={content.kind === "vocab" ? content.word.language : undefined}
        >
          {headline}
        </Heading>
      </div>
      {isNote(content) && <NoteContent content={content} picture={picture} />}
      {content.kind === "vocab" && onPlay && (
        <PlayButton word={content.word.word} labelled onPlay={onPlay} />
      )}
      {content.kind === "vocab" && <WordContent word={content.word} picture={picture} />}
      {content.kind === "quote" && (
        <QuoteContent text={content.text} work={content.work} note={content.note} clip={clip} />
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
    </article>
  );
}
