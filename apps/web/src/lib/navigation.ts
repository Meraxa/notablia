import { useCallback, useEffect, useRef, useState } from "react";

// Moving between what opens over the home page. Each one adds a browser history
// entry, so the browser's back button does what **Back** does (HOME-5).

/** An opened screen; its number tells it from the same screen opened again. */
type Opened<T> = { screen: T; number: number };

/**
 * A stack of screens that starts at `home`. `open` adds a screen, `back`
 * returns to the one before, and `home` returns to the first. A screen closes
 * at once, and the browser's history follows, so closing twice changes
 * nothing. `onLeave` runs whenever screens close, also with the browser's back
 * button. `moved` turns true with the first move, after which each screen that
 * opens takes focus (`Screen`).
 */
export function useScreens<T>(home: T, onLeave?: () => void) {
  const [stack, setStack] = useState<readonly Opened<T>[]>([{ screen: home, number: 0 }]);
  const [moved, setMoved] = useState(false);
  // For work that ends after the render it started in.
  const newest = useRef(stack);
  const opened = useRef(0);
  const leave = useRef(onLeave);
  useEffect(() => {
    leave.current = onLeave;
  }, [onLeave]);

  const show = useCallback((next: readonly Opened<T>[]) => {
    const shorter = next.length < newest.current.length;
    newest.current = next;
    setStack(next);
    setMoved(true);
    if (shorter) leave.current?.();
  }, []);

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
      if (depth < newest.current.length - 1) show(newest.current.slice(0, depth + 1));
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, [show]);

  const open = useCallback(
    (screen: T) => {
      history.pushState({ depth: newest.current.length }, "");
      opened.current++;
      show([...newest.current, { screen, number: opened.current }]);
    },
    [show],
  );

  const close = useCallback(
    (count: number) => {
      if (count < 1 || count >= newest.current.length) return;
      show(newest.current.slice(0, -count));
      history.go(-count);
    },
    [show],
  );
  const back = useCallback(() => close(1), [close]);
  const toHome = useCallback(() => close(newest.current.length - 1), [close]);

  /** Whether what is open now is still what is open, for work that ends later. */
  const still = useCallback(() => {
    const at = newest.current.at(-1);
    return () => newest.current.at(-1) === at;
  }, []);

  return {
    screen: (stack.at(-1) as Opened<T>).screen,
    depth: stack.length - 1,
    moved,
    open,
    back,
    home: toHome,
    still,
  };
}
