import type { Rating } from "@notablia/scheduler";
import { type RefObject, useEffect } from "react";
import { FEEDBACK } from "@/components/feedback-buttons";
import { isMac } from "@/lib/platform";
import type { SessionShown } from "./session";

const RATING_KEYS: Record<string, Rating> = { "1": 1, "2": 2, "3": 3, "4": 4 };

/**
 * Ctrl+Enter, and on a Mac also Cmd+Enter: **Never ask again**, on a card or
 * for a selection of items (SCH-29, SRC-45). It takes the key before the
 * focused control does, and does nothing on a link or without `onMark`.
 */
export function useMarkKey(busy: boolean, onMark: (() => void) | undefined) {
  useEffect(() => {
    const onChord = (event: KeyboardEvent) => {
      if (event.key !== "Enter" || event.altKey || event.shiftKey) return;
      if (event.ctrlKey === event.metaKey || (event.metaKey && !isMac())) return;
      if (event.target instanceof Element && event.target.closest("a")) return;
      event.preventDefault();
      event.stopPropagation();
      if (!busy && !event.repeat && !event.isComposing) onMark?.();
    };
    // Before anything on the card, where Enter answers, chooses or goes on.
    window.addEventListener("keydown", onChord, { capture: true });
    return () => window.removeEventListener("keydown", onChord, { capture: true });
  }, [busy, onMark]);
}

/**
 * The keys of a card or quote in a session or a lesson: the space bar shows
 * the answer, the keys 1 to 4 rate and the keys 1 to 3 answer a quote. An answer
 * to type takes every key as text; once it is checked, or a spoken word was
 * right, the Enter key continues wherever the focus is (VOC-11). A word
 * misheard twice is rated with the keys 1 to 4 (VOC-24), and so is a typed
 * answer that differs (EX-8). `show` is the **Show
 * answer** button.
 * Without anything to answer, `shown` is null. `onMark` is for `useMarkKey`.
 */
export function useAnswerKeys(
  shown: SessionShown | null,
  busy: boolean,
  show: RefObject<HTMLButtonElement | null>,
  onMark?: (() => void) | undefined,
) {
  useMarkKey(busy, onMark);

  useEffect(() => {
    if (!shown) return;
    const onKey = (event: KeyboardEvent) => {
      // Such as an Enter that a card already took for itself (`useEnter`).
      if (event.defaultPrevented) return;
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      const typing =
        shown.kind === "type" ||
        (shown.kind === "question" && shown.question.ask === "phrase") ||
        (shown.kind === "answer" && !shown.outcome && shown.typed === null);
      const key = typing ? undefined : RATING_KEYS[event.key];
      // A held key repeats: it would otherwise turn the card over and then
      // click Good, or Continue under a typed answer, which has focus by then.
      if (event.repeat) {
        if (event.key === "Enter" || key || (event.key === " " && !typing)) event.preventDefault();
        return;
      }
      // A quote's question is answered with its own controls (QUO-5, QUO-6).
      if (shown.kind === "question") return;
      if (shown.kind !== "quote" && shown.kind !== "card" && shown.outcome) {
        // Enter on a control, such as Continue itself, does what it does there.
        const target = event.target instanceof Element ? event.target : null;
        if (!busy && event.key === "Enter" && !target?.closest("a, button, input")) {
          event.preventDefault();
          shown.onContinue();
        }
        return;
      }
      if (typing) return;
      if (shown.kind === "quote") {
        const feedback = key && FEEDBACK[key - 1];
        if (feedback && !busy) {
          event.preventDefault();
          shown.onFeedback(feedback);
        }
        return;
      }
      if (event.key === " " && shown.kind === "card" && !shown.revealed) {
        // Space on another control, such as End session, does what it does there.
        const target = event.target instanceof Element ? event.target : null;
        if (target?.closest("a, button") && target !== show.current) return;
        event.preventDefault();
        shown.onReveal();
        return;
      }
      // A typed answer that differs, or a word misheard twice, is rated too.
      if (shown.kind === "order" || shown.kind === "match" || shown.kind === "fill") return;
      const toRate =
        shown.kind === "card" ? shown.revealed : shown.kind === "answer" || shown.heard !== null;
      if (key && toRate && !busy) {
        event.preventDefault();
        shown.onRate(key);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [shown, busy, show]);
}
