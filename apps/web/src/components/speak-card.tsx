import type { Interval, Rating } from "@notablia/scheduler";
import { Mic } from "lucide-react";
import { type RefObject, useId } from "react";
import { Answered } from "@/components/answer-form";
import { Key } from "@/components/key";
import { LearningCard } from "@/components/learning-card";
import { MainButton } from "@/components/main-button";
import { Notice } from "@/components/notice";
import { RatingButtons } from "@/components/rating-buttons";
import { Text } from "@/components/text";
import { Button } from "@/components/ui/button";
import { WordFace, type WordOutcome } from "@/components/word-card";
import type { VocabContent } from "@/kinds";
import type { OtherWord } from "@/kinds/vocab/answers";
import type { LoadedPicture } from "@/lib/pictures";
import { useEnter } from "@/lib/use-enter";
import { messages } from "@/messages/en";

/** What is going on, or what came of the last try (VOC-21, VOC-24, VOC-25, VOC-12). */
export type SpeakStatus =
  | { kind: "listening" }
  | { kind: "nothing" }
  | { kind: "misheard"; heard: string }
  | { kind: "other"; other: OtherWord };

export type SpeakCardProps = {
  /** The source's title. */
  source: string;
  word: VocabContent;
  /** The page the word comes from; shown only when it uses https (FEED-7). */
  url: string | null;
  status: SpeakStatus | null;
  /** Says who turns the voice into text, until the user has spoken once. */
  firstTime: boolean;
  /** What was heard the second time instead of the word: the user rates (VOC-24). */
  heard: string | null;
  /** How the answer went and when the card comes back; null while it is asked. */
  outcome: (WordOutcome & { comesBack: Interval }) | null;
  /** When the card would come back with each rating (SCH-2). */
  intervals: Record<Rating, Interval>;
  /** A note instead of the status, such as that the answer couldn't be stored (DEV-15). */
  notice?: string | null;
  /** Something is being stored. */
  busy: boolean;
  onSpeak: () => void;
  onStop: () => void;
  onGiveUp: () => void;
  /** Practises the word another way (VOC-22). */
  onCantSpeak: () => void;
  onRate: (rating: Rating) => void;
  onContinue: () => void;
  /** Plays the word once the card is turned over; null while it has no sound on the device (VOC-17). */
  onPlay?: (() => void) | null;
  /** The word's picture (VOC-29); null while it has none on the device. */
  picture?: LoadedPicture | null;
  /** The button that takes focus in each state: **Speak**, **Stop**, **Good** and **Continue**. */
  speakRef: RefObject<HTMLButtonElement | null>;
  stopRef: RefObject<HTMLButtonElement | null>;
  goodRef: RefObject<HTMLButtonElement | null>;
  continueRef: RefObject<HTMLButtonElement | null>;
};

function statusText(status: SpeakStatus): string {
  const m = messages.word;
  if (status.kind === "misheard") return m.heardOnce(status.heard);
  if (status.kind === "other") return m.alsoRight(status.other);
  return status.kind === "listening" ? m.listening : m.heardNothing;
}

/**
 * A word to say from its translation (VOC-21 to VOC-25), built on `LearningCard`:
 * **I don't know**, **Speak** and **Can't speak now**, and **Stop** while the
 * browser listens. Then the word with "Right", when it comes back and
 * **Continue**; or, misheard twice, with what was heard and the four ratings.
 */
export function SpeakCard(props: SpeakCardProps) {
  const { source, word, url, status, heard, outcome, notice = null, busy } = props;
  const m = messages.word;
  const id = useId();
  const revealed = outcome !== null || heard !== null;
  const unlessBusy = (act: () => void) => () => {
    if (!busy) act();
  };

  const listening = status?.kind === "listening";
  useEnter(busy || revealed ? null : listening ? props.onStop : props.onSpeak);

  let actions = (
    <div className="grid grid-cols-2 gap-2 lg:mx-auto lg:w-full lg:max-w-md">
      <Button aria-disabled={busy || undefined} onClick={unlessBusy(props.onGiveUp)}>
        {m.dontKnow}
      </Button>
      <Button
        ref={props.speakRef}
        variant="primary"
        aria-describedby={`${id}-prompt ${id}-ask`}
        aria-disabled={busy || undefined}
        onClick={unlessBusy(props.onSpeak)}
      >
        <Mic aria-hidden="true" className="size-5" />
        {m.speak}
        <Key>{messages.keys.enter}</Key>
      </Button>
      <Button
        variant="quiet"
        className="col-span-2"
        aria-disabled={busy || undefined}
        onClick={unlessBusy(props.onCantSpeak)}
      >
        {m.cantSpeak}
      </Button>
    </div>
  );
  if (outcome) {
    actions = (
      <Answered
        comesBack={outcome.comesBack}
        onContinue={props.onContinue}
        continueRef={props.continueRef}
      />
    );
  } else if (heard !== null) {
    actions = (
      <RatingButtons
        intervals={props.intervals}
        onRate={props.onRate}
        disabled={busy}
        goodRef={props.goodRef}
      />
    );
  } else if (listening) {
    actions = (
      <MainButton
        ref={props.stopRef}
        shortcut={messages.keys.enter}
        aria-disabled={busy || undefined}
        onClick={unlessBusy(props.onStop)}
      >
        {m.stop}
      </MainButton>
    );
  }

  return (
    <>
      <LearningCard>
        <WordFace
          source={source}
          direction="produce"
          word={word}
          url={url}
          revealed={revealed}
          outcome={outcome}
          heard={heard}
          promptId={`${id}-prompt`}
          onPlay={props.onPlay ?? null}
          picture={props.picture ?? null}
        />
        {!revealed && (
          <div id={`${id}-ask`} className="grid gap-3">
            <Text tone="muted">{m.sayIt(word.language)}</Text>
            {props.firstTime && (
              <Text tone="muted" size="sm">
                {m.whoListens}
              </Text>
            )}
          </div>
        )}
        {!revealed && !notice && status && <Notice>{statusText(status)}</Notice>}
        {notice && <Notice>{notice}</Notice>}
      </LearningCard>
      {actions}
    </>
  );
}
