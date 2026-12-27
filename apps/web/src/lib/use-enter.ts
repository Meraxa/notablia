import { useEffect } from "react";

/**
 * The Enter key does the page's next step while no button, link or field has
 * the focus (HOME-8, HOME-20). A held key repeats and does nothing. Null
 * turns it off.
 */
export function useEnter(act: (() => void) | null) {
  useEffect(() => {
    if (!act) return;
    const onKey = (event: KeyboardEvent) => {
      const at = event.target as HTMLElement;
      if (event.key !== "Enter" || event.repeat) return;
      if (at !== document.body && !at.matches("h1, h2")) return;
      event.preventDefault();
      act();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [act]);
}
