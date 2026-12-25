import { Volume2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { messages } from "@/messages/en";

type PlayButtonProps = {
  /** The word it plays, which names the button for screen readers. */
  word: string;
  /** Shows "Play" next to the icon, where the word isn't on the same line. */
  labelled?: boolean;
  onPlay: () => void;
};

/**
 * **Play** for a word: its sound, each time it is selected (VOC-17). A click
 * leaves the focus where it is, so that the space bar still turns the card
 * over and the Enter key still continues.
 */
export function PlayButton({ word, labelled = false, onPlay }: PlayButtonProps) {
  const m = messages.word;
  return (
    <Button
      variant={labelled ? "secondary" : "icon"}
      // The icon alone is taller than its line, which stays as high as without it.
      className={labelled ? "justify-self-start" : "-my-2 shrink-0"}
      aria-label={m.playWord(word)}
      onMouseDown={(event) => event.preventDefault()}
      onClick={onPlay}
    >
      <Volume2 aria-hidden="true" className={labelled ? "size-5" : "size-6"} />
      {labelled && m.play}
    </Button>
  );
}
