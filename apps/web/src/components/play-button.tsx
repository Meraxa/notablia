import { Volume2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { messages } from "@/messages/en";

/** **Play** next to a word: its sound, each time it is selected (VOC-17). */
export function PlayButton({ word, onPlay }: { word: string; onPlay: () => void }) {
  return (
    <Button
      variant="icon"
      className="shrink-0"
      aria-label={messages.word.play(word)}
      onClick={onPlay}
    >
      <Volume2 aria-hidden="true" className="size-6" />
    </Button>
  );
}
