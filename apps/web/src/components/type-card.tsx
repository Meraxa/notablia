import type { Interval } from "@notablia/scheduler";
import { type RefObject, useId, useState } from "react";
import { Card } from "@/components/card";
import { Notice } from "@/components/notice";
import { Text } from "@/components/text";
import { TextField } from "@/components/text-field";
import { Button } from "@/components/ui/button";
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

/** Below a word notablia has rated: when it comes back, and **Continue** (VOC-11). */
export function Answered({
  comesBack,
  onContinue,
  continueRef,
}: {
  comesBack: Interval;
  onContinue: () => void;
  continueRef: RefObject<HTMLButtonElement | null>;
}) {
  const id = useId();
  return (
    <div className="grid gap-2 text-center">
      <div id={id}>
        <Text tone="muted" size="sm">
          {messages.word.comesBack(comesBack)}
        </Text>
      </div>
      <Button
        ref={continueRef}
        variant="primary"
        className="w-full"
        aria-describedby={id}
        onClick={onContinue}
      >
        {messages.word.continue}
      </Button>
    </div>
  );
}

/**
 * A word to type from its translation (VOC-9 to VOC-12), built on `Card`: the
 * text field with **I don't know** and **Check**, which the Enter key does
 * too; then the word, how the answer went, when it comes back and
 * **Continue**. The field keeps the keyboard from giving the answer. It fills
 * the height it is given.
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
  const [typed, setTyped] = useState("");
  const [tries, setTries] = useState(0);
  // An answer needs a letter or a digit: nothing else is compared (VOC-10).
  const empty = !/[\p{L}\p{N}]/u.test(typed);

  return (
    <form
      className="flex flex-1 flex-col gap-4"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        if (outcome || empty || busy) return;
        if (!onCheck(typed.trim())) {
          setTyped("");
          setTries(tries + 1);
          fieldRef.current?.focus();
        }
      }}
    >
      <Card className="flex-1 content-start gap-4 px-5 py-6">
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
        {!outcome && (
          <TextField
            ref={fieldRef}
            label={m.typeIt(word.language)}
            describedBy={speechFailed ? `${id}-prompt ${id}-note` : `${id}-prompt`}
            lang={word.language}
            autoComplete="off"
            autoCapitalize="off"
            autoCorrect="off"
            spellCheck={false}
            enterKeyHint="done"
            value={typed}
            onChange={(event) => setTyped(event.target.value)}
          />
        )}
        {/* A new notice for each try, so that the same word again is announced again. */}
        {!outcome && !notice && other && <Notice key={tries}>{m.alsoRight(other)}</Notice>}
        {!outcome && !notice && !other && speechFailed && (
          <Notice id={`${id}-note`}>{m.speechUnavailable}</Notice>
        )}
        {notice && <Notice>{notice}</Notice>}
      </Card>
      {outcome ? (
        <Answered comesBack={outcome.comesBack} onContinue={onContinue} continueRef={continueRef} />
      ) : (
        <div className="grid grid-cols-2 gap-2">
          <Button
            aria-disabled={busy || undefined}
            onClick={() => {
              if (!busy) onGiveUp();
            }}
          >
            {m.dontKnow}
          </Button>
          <Button
            type="submit"
            variant="primary"
            disabled={empty}
            aria-disabled={busy || undefined}
          >
            {m.check}
          </Button>
        </div>
      )}
    </form>
  );
}
