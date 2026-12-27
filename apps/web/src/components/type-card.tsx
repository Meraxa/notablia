import type { Interval } from "@notablia/scheduler";
import { type RefObject, useId } from "react";
import { Answered, AnswerForm } from "@/components/answer-form";
import { Notice } from "@/components/notice";
import { WordFace, type WordOutcome } from "@/components/word-card";
import type { VocabContent } from "@/kinds";
import type { OtherWord } from "@/kinds/vocab/answers";
import type { LoadedPicture } from "@/lib/pictures";
import { messages } from "@/messages/en";

type TypeCardProps = {
  /** The source's title. */
  source: string;
  word: VocabContent;
  /** The page the word comes from; shown only when it uses https (FEED-7). */
  url: string | null;
  /** Another word that is right too, typed just before (VOC-12). */
  other: OtherWord | null;
  /** The word was to be said, but the browser couldn't recognize speech (VOC-22). */
  speechFailed?: boolean;
  /** A note instead of those two, such as that the answer couldn't be stored (DEV-15). */
  notice?: string | null;
  /** How the answer went and when the card comes back; null while it is asked. */
  outcome: (WordOutcome & { comesBack: Interval }) | null;
  /** The rating is being stored. */
  busy: boolean;
  /** Checks the answer; false when another word was typed, and the user tries again. */
  onCheck: (typed: string) => boolean;
  onGiveUp: () => void;
  onContinue: () => void;
  /** Plays the word once the answer was checked; null while it has no sound on the device (VOC-17). */
  onPlay?: (() => void) | null;
  /** The word's picture, small while the word is typed (VOC-30); null while it has none on the device. */
  picture?: LoadedPicture | null;
  /** The text field, which takes focus for each card. */
  fieldRef: RefObject<HTMLInputElement | null>;
  /** **Continue**, which takes focus once the answer was checked. */
  continueRef: RefObject<HTMLButtonElement | null>;
};

/**
 * A word to type from its translation (VOC-9 to VOC-12), built on
 * `AnswerForm`: the translation, the field, then the word, how the answer
 * went, when it comes back and **Continue**. It fills the height it is given.
 */
export function TypeCard({
  source,
  word,
  url,
  other,
  speechFailed = false,
  notice = null,
  outcome,
  busy,
  onCheck,
  onGiveUp,
  onContinue,
  onPlay = null,
  picture = null,
  fieldRef,
  continueRef,
}: TypeCardProps) {
  const m = messages.word;
  const id = useId();
  return (
    <AnswerForm
      label={m.typeIt(word.language)}
      lang={word.language}
      describedBy={speechFailed ? `${id}-prompt ${id}-note` : `${id}-prompt`}
      busy={busy}
      onCheck={onCheck}
      onGiveUp={onGiveUp}
      fieldRef={fieldRef}
      note={(tries) => (
        <>
          {/* A new notice for each try, so that the same word again is announced again. */}
          {!outcome && !notice && other && <Notice key={tries}>{m.alsoRight(other)}</Notice>}
          {!outcome && !notice && !other && speechFailed && (
            <Notice id={`${id}-note`}>{m.speechUnavailable}</Notice>
          )}
          {notice && <Notice>{notice}</Notice>}
        </>
      )}
      answered={
        outcome && (
          <Answered
            comesBack={outcome.comesBack}
            onContinue={onContinue}
            continueRef={continueRef}
          />
        )
      }
    >
      <WordFace
        source={source}
        direction="produce"
        word={word}
        url={url}
        revealed={outcome !== null}
        outcome={outcome}
        promptId={`${id}-prompt`}
        onPlay={onPlay}
        picture={picture}
        smallPicture={outcome === null}
      />
    </AnswerForm>
  );
}
