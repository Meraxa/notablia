import { type RefObject, useEffect, useRef, useState } from "react";

/**
 * For stories of what happens inside a card: selects these buttons, one after
 * another. The story stays invisible until then, so it is only looked at and
 * operated in the state it is about.
 */
export function useClicks(names: readonly string[]): {
  ref: RefObject<HTMLDivElement | null>;
  className: string;
} {
  const ref = useRef<HTMLDivElement>(null);
  const started = useRef(false);
  const [done, setDone] = useState(false);
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    void (async () => {
      for (const name of names) {
        const buttons = [...(ref.current?.querySelectorAll("button") ?? [])];
        buttons.find((button) => button.textContent === name)?.click();
        await new Promise(requestAnimationFrame);
      }
      setDone(true);
    })();
  }, [names]);
  return { ref, className: done ? "" : "invisible" };
}
