import { useEffect } from "react";

/**
 * The Enter key does the page's next step while no button, link or field has
 * the focus (HOME-8, HOME-20). A held key does it once, also on the button
 * itself, so nothing goes by unread. Null turns it off.
 */
export function useEnter(act: (() => void) | null) {
  useEffect(() => {
    if (!act) return;
    const onKey = (event: KeyboardEvent) => {
      const at = event.target as HTMLElement;
      if (event.key !== "Enter") return;
      if (event.repeat) return event.preventDefault();
      if (at !== document.body && !at.matches("h1, h2")) return;
      event.preventDefault();
      act();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [act]);
}
