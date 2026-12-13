import type { Rating } from "@notablia/scheduler";
import { type RefObject, useEffect } from "react";
import { FEEDBACK } from "@/components/feedback-buttons";
import type { SessionShown } from "./session";

const RATING_KEYS: Record<string, Rating> = { "1": 1, "2": 2, "3": 3, "4": 4 };

/**
 * The keys of a card or quote in a session or a lesson: the space bar shows
 * the answer, the keys 1 to 4 rate and the keys 1 to 3 answer a quote. `show`
 * is the **Show answer** button. Without anything to answer, `shown` is null.
 */
export function useAnswerKeys(
  shown: SessionShown | null,
  busy: boolean,
  show: RefObject<HTMLButtonElement | null>,
) {
  useEffect(() => {
    if (!shown) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      const key = RATING_KEYS[event.key];
      // A held key repeats: it would otherwise turn the card over and then
      // click Good, which has focus by then, when it is let go.
      if (event.repeat) {
        if (event.key === " " || key) event.preventDefault();
        return;
      }
      if (shown.kind === "quote") {
        const feedback = key && FEEDBACK[key - 1];
        if (feedback && !busy) {
          event.preventDefault();
          shown.onFeedback(feedback);
        }
        return;
      }
      if (event.key === " " && !shown.revealed) {
        // Space on another control, such as End session, does what it does there.
        const target = event.target instanceof Element ? event.target : null;
        if (target?.closest("a, button") && target !== show.current) return;
        event.preventDefault();
        shown.onReveal();
        return;
      }
      if (key && shown.revealed && !busy) {
        event.preventDefault();
        shown.onRate(key);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [shown, busy, show]);
}
