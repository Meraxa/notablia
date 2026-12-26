import { Volume2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { messages } from "@/messages/en";

type PlayButtonProps = {
  /** The word it plays, which names the button for screen readers; null where it mustn't be given away (VOC-18). */
  word: string | null;
  /** Shows "Play" next to the icon, where the word isn't on the same line. */
  labelled?: boolean;
  onPlay: () => void;
};

/**
 * **Play** for a word: its sound, each time it is selected (VOC-17). A click
 * leaves the focus where it is, so that the space bar still turns the card
 * over and the Enter key still continues. Without a word, it is always labelled.
 */
export function PlayButton({ word, labelled = word === null, onPlay }: PlayButtonProps) {
  const m = messages.word;
  // The icon alone is taller than its line, which stays as high as without it.
  const inline = "-my-2 shrink-0";
  const size = word === null ? "w-full" : labelled ? "justify-self-start" : inline;
  return (
    <Button
      variant={labelled ? "secondary" : "icon"}
      className={size}
      aria-label={word === null ? undefined : m.playWord(word)}
      onMouseDown={(event) => event.preventDefault()}
      onClick={onPlay}
    >
      <Volume2 aria-hidden="true" className={labelled ? "size-5" : "size-6"} />
      {labelled && m.play}
    </Button>
  );
}
