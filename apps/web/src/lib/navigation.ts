import { useCallback, useEffect, useState } from "react";

// Moving between the signed-in screens. Each screen opened from another adds
// a browser history entry, so the browser's and the phone's back button do
// what the header's Back does (docs/architecture/design-system.md).

/**
 * A stack of screens that starts at `home`. `open` adds a screen, `back`
 * returns to the one before, and `home` returns to the first. Leaving a
 * screen goes through the browser's history, whose `popstate` shortens the stack.
 * `moved` turns true with the first move, after which each screen that opens
 * takes focus (`Screen`).
 */
export function useScreens<T>(home: T) {
  const [stack, setStack] = useState<T[]>([home]);
  const [moved, setMoved] = useState(false);

  useEffect(() => {
    // The app starts at home, whatever the entry it starts on said: after a
    // reload on an opened screen, the entry still says its old depth, and the
    // next screen opened would share it, so leaving that screen would change
    // nothing.
    history.replaceState({ ...(history.state as object | null), depth: 0 }, "");
  }, []);

  useEffect(() => {
    const onPop = (event: PopStateEvent) => {
      const depth = (event.state as { depth?: number } | null)?.depth ?? 0;
      setStack((current) => (depth < current.length - 1 ? current.slice(0, depth + 1) : current));
      setMoved(true);
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  const open = useCallback(
    (screen: T) => {
      history.pushState({ depth: stack.length }, "");
      setStack([...stack, screen]);
      setMoved(true);
    },
    [stack],
  );

  const back = useCallback(() => history.back(), []);

  const toHome = useCallback(() => {
    if (stack.length > 1) history.go(-(stack.length - 1));
  }, [stack]);

  return { screen: stack.at(-1) as T, moved, open, back, home: toHome };
}
