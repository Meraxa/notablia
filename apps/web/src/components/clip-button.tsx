import { Square, Volume2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { Clip } from "@/lib/sound";
import { messages } from "@/messages/en";

/**
 * **Play the clip** of a podcast quote, and **Stop** while it plays (QUO-9,
 * QUO-10). Like `PlayButton`, a click leaves the focus where it is, so that
 * the keys of the card still work.
 */
export function ClipButton({ playing, onPlay, onStop }: Clip) {
  const m = messages.quote;
  const Icon = playing ? Square : Volume2;
  return (
    <Button
      className="justify-self-start"
      onMouseDown={(event) => event.preventDefault()}
      onClick={(event) => {
        // The second click of a double one was meant for the question before (QUO-9).
        if (event.detail > 1) return;
        if (playing) onStop();
        else onPlay();
      }}
    >
      <Icon aria-hidden="true" className="size-5" />
      {playing ? m.stop : m.playClip}
    </Button>
  );
}
