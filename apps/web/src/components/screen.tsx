import { ArrowLeft, X } from "lucide-react";
import {
  createContext,
  type ReactNode,
  type RefObject,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
} from "react";
import { Heading } from "@/components/heading";
import { Button } from "@/components/ui/button";
import { usePanel } from "@/components/ui/panel";
import { cn } from "@/lib/cn";
import { messages } from "@/messages/en";

/**
 * True where a screen opens from another one: it then moves focus to its
 * heading, so screen readers start reading the new screen instead of
 * losing focus with the button that opened it (WCAG 2.4.3).
 */
export const MoveFocus = createContext(false);

/**
 * Moves focus to the page's level-1 heading when it opens in the panel or from
 * another page (`MoveFocus`), and shows the panel from its top. Content that
 * took the focus before the page was painted keeps it, and its place.
 */
export function useFocusOnOpen(page: RefObject<HTMLElement | null>) {
  const inPanel = usePanel() !== null;
  // Only as it opens: a page that stays, such as the home page behind the panel, keeps its place.
  const moveFocus = useRef(useContext(MoveFocus) || inPanel);
  useEffect(() => {
    if (!moveFocus.current || page.current?.contains(document.activeElement)) return;
    const panel = page.current?.closest("[role=dialog]");
    if (panel) panel.scrollTop = 0;
    page.current?.querySelector<HTMLElement>("h1")?.focus();
  }, [page]);
}

/**
 * Keeps what takes the focus in the panel below its top line, which can be of
 * any height, such as with a selection's actions in a narrow window (WCAG 2.4.11).
 */
function useRoomForFocus(header: RefObject<HTMLElement | null>) {
  useLayoutEffect(() => {
    const line = header.current;
    const panel = line?.closest<HTMLElement>("[role=dialog]");
    if (!line || !panel) return;
    const observer = new ResizeObserver(() => {
      // With room for the focus ring.
      panel.style.scrollPaddingTop = `${line.offsetHeight + 8}px`;
    });
    observer.observe(line);
    return () => {
      observer.disconnect();
      panel.style.scrollPaddingTop = "";
    };
  }, [header]);
}

type ScreenProps = {
  title: string;
  /** **Back**, for what opened from another content of the panel (HOME-4). */
  onBack?: (() => void) | undefined;
  /** The ID of a notice that says what just happened, read with the title when it takes the focus. */
  describedBy?: string | undefined;
  /**
   * What stands in the top line, which stays in view, such as a selection's text and actions
   * (SRC-45). Its parts stand side by side; those with `order-last` on a line below.
   */
  bar?: ReactNode;
  /** The bar says something in the title's place, which then only names the panel. */
  titleHidden?: boolean;
  children: ReactNode;
};

/**
 * What the panel over the home page shows, such as a source or the settings
 * (HOME-4): its name, with **Back** before it when it opened from another
 * content of the panel, **Close**, and its cards below.
 */
export function Screen({
  title,
  onBack,
  describedBy,
  bar,
  titleHidden = false,
  children,
}: ScreenProps) {
  const frame = useRef<HTMLDivElement>(null);
  const header = useRef<HTMLElement>(null);
  const panel = usePanel();
  useFocusOnOpen(frame);
  useRoomForFocus(header);
  const heading = (
    <Heading level={1} variant="display" hidden={titleHidden} describedBy={describedBy}>
      {title}
    </Heading>
  );
  return (
    <div ref={frame} className="mx-auto grid w-full max-w-lg content-start gap-4">
      {/* A little wider than the cards, so their shadows don't show beside it when they scroll behind it. */}
      <header
        ref={header}
        className={cn(
          "sticky top-0 z-10 -mx-1 flex min-h-20 items-center gap-2 bg-background px-1",
          bar && "flex-wrap py-2",
        )}
      >
        {onBack && (
          <Button variant="icon" aria-label={messages.nav.back} onClick={onBack}>
            <ArrowLeft aria-hidden="true" className="size-6" />
          </Button>
        )}
        <div className={titleHidden ? "contents" : "flex-1"}>
          {panel ? panel.title(heading) : heading}
        </div>
        {bar}
        {panel && (
          <Button variant="icon" aria-label={messages.nav.close} onClick={panel.onClose}>
            <X aria-hidden="true" className="size-6" />
          </Button>
        )}
      </header>
      {children}
    </div>
  );
}
