import { useCallback, useEffect, useRef, useState } from "react";

/** What the user moves the page with; a scroll without one of these is the page's own. */
const MOVES = ["wheel", "keydown", "pointerdown", "touchmove"] as const;

/**
 * Which of the page's sections the user looks at (HOME-2): the last one that
 * starts in the upper third of the window, or at the end of the page the last.
 * The section a link just led to, marked with the second value, counts until
 * the user moves the page: near its end, it may not reach the top.
 */
export function useSectionInView<T extends string>(
  ids: readonly T[],
): [current: T | undefined, mark: (id: T) => void] {
  const [current, setCurrent] = useState<T | undefined>(undefined);
  const marked = useRef(false);
  const all = ids.join(" ");
  useEffect(() => {
    const names = all.split(" ") as T[];
    const look = () => {
      if (marked.current) return;
      const page = document.documentElement;
      const atEnd =
        window.scrollY > 0 && window.scrollY + window.innerHeight >= page.scrollHeight - 4;
      const started = names.filter((id) => {
        const section = document.getElementById(id);
        return section && section.getBoundingClientRect().top < window.innerHeight / 3;
      });
      setCurrent((atEnd ? names : started).at(-1));
    };
    const release = () => {
      marked.current = false;
    };
    look();
    window.addEventListener("scroll", look, { passive: true });
    window.addEventListener("resize", look);
    for (const move of MOVES) window.addEventListener(move, release, { passive: true });
    return () => {
      window.removeEventListener("scroll", look);
      window.removeEventListener("resize", look);
      for (const move of MOVES) window.removeEventListener(move, release);
    };
  }, [all]);
  const mark = useCallback((id: T) => {
    marked.current = true;
    setCurrent(id);
  }, []);
  return [current && ids.includes(current) ? current : ids[0], mark];
}
