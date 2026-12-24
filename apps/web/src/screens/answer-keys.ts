import type { Rating } from "@notablia/scheduler";
import { type RefObject, useEffect } from "react";
import { FEEDBACK } from "@/components/feedback-buttons";
import type { SessionShown } from "./session";

const RATING_KEYS: Record<string, Rating> = { "1": 1, "2": 2, "3": 3, "4": 4 };

/**
 * The keys of a card or quote in a session or a lesson: the space bar shows
 * the answer, the keys 1 to 4 rate and the keys 1 to 3 answer a quote. A word
 * to type takes every key as text; once it is checked, the Enter key continues
 * wherever the focus is (VOC-11). `show` is the **Show answer** button.
 * Without anything to answer, `shown` is null.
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
      const typing = shown.kind === "type";
      const key = typing ? undefined : RATING_KEYS[event.key];
      // A held key repeats: it would otherwise turn the card over and then
      // click Good, or Continue under a typed answer, which has focus by then.
      if (event.repeat) {
        if (event.key === "Enter" || key || (event.key === " " && !typing)) event.preventDefault();
        return;
      }
      if (shown.kind === "type") {
        // Enter on a control, such as Continue itself, does what it does there.
        const target = event.target instanceof Element ? event.target : null;
        if (event.key === "Enter" && shown.outcome && !target?.closest("a, button, input")) {
          event.preventDefault();
          shown.onContinue();
        }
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
