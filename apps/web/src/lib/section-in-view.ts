import { useEffect, useState } from "react";

/**
 * Which of the page's sections the user looks at (HOME-2): the last one that
 * starts in the upper third of the window, or at the end of the page the last.
 */
export function useSectionInView<T extends string>(ids: readonly T[]): T | undefined {
  const [current, setCurrent] = useState<T | undefined>(undefined);
  const all = ids.join(" ");
  useEffect(() => {
    const names = all.split(" ") as T[];
    const look = () => {
      const page = document.documentElement;
      const atEnd =
        window.scrollY > 0 && window.scrollY + window.innerHeight >= page.scrollHeight - 4;
      const started = names.filter((id) => {
        const section = document.getElementById(id);
        return section && section.getBoundingClientRect().top < window.innerHeight / 3;
      });
      setCurrent((atEnd ? names : started).at(-1));
    };
    look();
    window.addEventListener("scroll", look, { passive: true });
    window.addEventListener("resize", look);
    return () => {
      window.removeEventListener("scroll", look);
      window.removeEventListener("resize", look);
    };
  }, [all]);
  return current && ids.includes(current) ? current : ids[0];
}
