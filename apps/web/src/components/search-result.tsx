import { useEffect, useId, useRef, useState } from "react";
import { ExternalLink } from "@/components/external-link";
import { Heading } from "@/components/heading";
import { httpsHref } from "@/components/markdown";
import { NoteContent } from "@/components/note-content";
import { Notice } from "@/components/notice";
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
  /** Takes a marked item back (SCH-31); null for every other one. */
  onLearnAgain?: (() => Promise<void>) | null | undefined;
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
  onLearnAgain = null,
  onPlay = null,
  clip = null,
  picture,
}: SearchResultProps) {
  const href = url ? httpsHref(url) : null;
  const schedule = useRef<HTMLFieldSetElement>(null);
  const statusId = useId();
  const takenBack = useRef(false);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  // The button goes with the mark, so the new status takes the focus (SCH-31).
  useEffect(() => {
    if (onLearnAgain || !takenBack.current) return;
    takenBack.current = false;
    schedule.current?.focus();
  }, [onLearnAgain]);

  async function takeBack() {
    if (!onLearnAgain || busy) return;
    takenBack.current = true;
    setFailed(false);
    setBusy(true);
    try {
      await onLearnAgain();
    } catch {
      takenBack.current = false;
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }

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
      <fieldset ref={schedule} aria-labelledby={statusId} tabIndex={-1} className="min-w-0">
        <div id={statusId}>
          {status.map(({ id, text }) => (
            <Text key={id} tone="muted" size="sm">
              {text}
            </Text>
          ))}
        </div>
      </fieldset>
      {onLearnAgain && (
        <Button aria-disabled={busy || undefined} onClick={() => void takeBack()}>
          {messages.search.learnAgain}
        </Button>
      )}
      {failed && <Notice>{messages.session.markUnsaved}</Notice>}
      {onOpenLesson && <Button onClick={onOpenLesson}>{messages.search.openLesson}</Button>}
      {href && <ExternalLink href={href}>{messages.session.openInSource}</ExternalLink>}
    </article>
  );
}
