import type { Direction } from "@notablia/scheduler";
import { Check, X } from "lucide-react";
import { ExternalLink } from "@/components/external-link";
import { Heading } from "@/components/heading";
import { LearningCard } from "@/components/learning-card";
import { httpsHref, Markdown } from "@/components/markdown";
import { Notice } from "@/components/notice";
import { Picture } from "@/components/picture";
import { PlayButton } from "@/components/play-button";
import { Text } from "@/components/text";
import type { VocabContent } from "@/kinds";
import type { LoadedPicture } from "@/lib/pictures";
import { messages } from "@/messages/en";

/** How a typed or spoken answer went (VOC-11, VOC-23). */
export interface WordOutcome {
  right: boolean;
  /** Null after **I don't know**, and for a spoken answer. */
  typed: string | null;
}

export type WordCardProps = {
  /** The source's title, above the direction. */
  source: string;
  /** What is shown and what is recalled (VOC-1). */
  direction: Direction;
  word: VocabContent;
  /** The page the word comes from; shown only when it uses https (FEED-7). */
  url: string | null;
  /** Whether the card is turned over and shows the other side. */
  revealed: boolean;
  /** The ID of the part that asks, which describes **Show answer** or the field to type in. */
  promptId?: string | undefined;
  /** Plays the word's sound; null while it has none on the device (VOC-17). */
  onPlay?: (() => void) | null;
  /** The word's picture, which shows with its translation; null while it has none on the device (VOC-29). */
  picture?: LoadedPicture | null;
  /** A listening card: until it is turned over, only **Play** stands for the word (VOC-18). */
  listening?: boolean;
  /** The word was to be said, but the browser couldn't recognize speech (VOC-22). */
  speechFailed?: boolean;
  /** A note at the end of the card, such as that the answer couldn't be stored (DEV-15). */
  notice?: string | null;
};

/** The example sentence with its translation, and the note, each if the word has it. */
function WordDetails({ word }: { word: VocabContent }) {
  const { example, exampleTranslation, note, language, translationLanguage } = word;
  return (
    <>
      {(example || exampleTranslation) && (
        <div className="grid gap-1">
          {example && (
            <div lang={language}>
              <Markdown>{example}</Markdown>
            </div>
          )}
          {exampleTranslation && (
            <div lang={translationLanguage}>
              <Markdown muted>{exampleTranslation}</Markdown>
            </div>
          )}
        </div>
      )}
      {note && <Markdown>{note}</Markdown>}
    </>
  );
}

/** A word's content under its headline, in a search result, with its picture, and the changes view. */
export function WordContent({
  word,
  picture = null,
}: {
  word: VocabContent;
  picture?: LoadedPicture | null | undefined;
}) {
  return (
    <>
      <Picture picture={picture} alt="" size="word" />
      <p
        lang={word.translationLanguage}
        className="font-content leading-relaxed text-foreground wrap-anywhere"
      >
        {word.translation}
      </p>
      <WordDetails word={word} />
    </>
  );
}

/** "Right", or "Not quite" with what was typed or `chosen`; nothing after **I don't know** (VOC-11, EX-8, QUO-7). */
export function Outcome({ right, typed, chosen = false }: WordOutcome & { chosen?: boolean }) {
  const m = messages.word;
  if (!right && typed === null) return null;
  const Icon = right ? Check : X;
  return (
    <div className="grid gap-1">
      <p
        className={`flex items-center gap-1.5 font-semibold ${right ? "text-success" : "text-danger"}`}
      >
        <Icon aria-hidden="true" className="size-5 shrink-0" />
        {right ? m.right : m.notQuite}
      </p>
      {!right && typed !== null && (
        <Text tone="muted">{chosen ? messages.quote.youChose(typed) : m.youTyped(typed)}</Text>
      )}
    </div>
  );
}

/**
 * What a word's card shows, on `WordCard`, `TypeCard` and `SpeakCard`: the source, the
 * direction and the side to recall from; turned over, the other side, the
 * example, the note and **Open in source** (VOC-8). The word itself, on either
 * side, has **Play** next to it (VOC-17); a listening card shows only **Play**
 * until it is turned over (VOC-18). The word's picture stands above its
 * translation, on whichever side that is (VOC-29). Screen readers announce
 * the word and the answer as they appear.
 */
export function WordFace({
  source,
  direction,
  word,
  url,
  revealed,
  outcome,
  heard = null,
  promptId,
  onPlay = null,
  picture = null,
  smallPicture = false,
  listening = false,
}: Omit<WordCardProps, "speechFailed" | "notice"> & {
  outcome?: WordOutcome | null;
  /** What was heard instead of the word, which the user then rates (VOC-24). */
  heard?: string | null;
  /** Leaves room for a phone's keyboard below the picture (VOC-30). */
  smallPicture?: boolean;
}) {
  const href = url ? httpsHref(url) : null;
  const sides = [
    { text: word.word, lang: word.language },
    { text: word.translation, lang: word.translationLanguage },
  ] as const;
  const [front, back] = direction === "understand" ? sides : [sides[1], sides[0]];
  const hidden = listening && !revealed;
  const play = onPlay && <PlayButton word={word.word} onPlay={onPlay} />;
  const shown = <Picture picture={picture} alt="" size={smallPicture ? "small" : "word"} />;
  return (
    <div aria-live="polite" className="grid gap-3">
      <div className="flex items-end justify-between gap-2">
        {/* Without Play, which is no part of what the card asks. */}
        <div id={promptId} className="grid gap-3">
          <div>
            <Text tone="muted" size="sm">
              {source}
            </Text>
            <Text tone="muted" size="sm">
              {messages.word.direction(direction, word)}
            </Text>
          </div>
          {direction === "produce" && shown}
          {hidden ? (
            <Heading level={1} hidden>
              {messages.word.listen}
            </Heading>
          ) : (
            <Heading level={1} variant="display" lang={front.lang}>
              {front.text}
            </Heading>
          )}
        </div>
        {direction === "understand" && !hidden && play}
      </div>
      {hidden && onPlay && <PlayButton word={null} onPlay={onPlay} />}
      {revealed && (
        <div className="grid gap-3 border-t border-line pt-3">
          {outcome && <Outcome {...outcome} />}
          {heard !== null && <Text tone="muted">{messages.word.heard(heard)}</Text>}
          {direction === "understand" && shown}
          <div className="flex items-center justify-between gap-2">
            <p
              lang={back.lang}
              className="font-content text-2xl font-semibold leading-tight text-foreground wrap-anywhere"
            >
              {back.text}
            </p>
            {direction === "produce" && play}
          </div>
          <WordDetails word={word} />
          {href && <ExternalLink href={href}>{messages.session.openInSource}</ExternalLink>}
        </div>
      )}
    </div>
  );
}

/** The ID of the note on a card whose question has `promptId`. */
export const noteId = (promptId: string) => `${promptId}-note`;

/**
 * A word's flip card (VOC-8), built on `LearningCard`: one side to recall the other
 * from, and once turned over both, with the example and the note.
 */
export function WordCard({ speechFailed = false, notice = null, ...face }: WordCardProps) {
  return (
    <LearningCard>
      <WordFace {...face} />
      {speechFailed && !face.revealed && (
        <Notice id={face.promptId && noteId(face.promptId)}>
          {messages.word.speechUnavailable}
        </Notice>
      )}
      {notice && <Notice>{notice}</Notice>}
    </LearningCard>
  );
}
