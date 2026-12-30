import { ArrowLeft, X } from "lucide-react";
import {
  createContext,
  type ReactNode,
  type RefObject,
  useContext,
  useEffect,
  useRef,
} from "react";
import { Heading } from "@/components/heading";
import { Button } from "@/components/ui/button";
import { usePanel } from "@/components/ui/panel";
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

type ScreenProps = {
  title: string;
  /** **Back**, for what opened from another content of the panel (HOME-4). */
  onBack?: (() => void) | undefined;
  children: ReactNode;
};

/**
 * What the panel over the home page shows, such as a source or the settings
 * (HOME-4): its name, with **Back** before it when it opened from another
 * content of the panel, **Close**, and its cards below.
 */
export function Screen({ title, onBack, children }: ScreenProps) {
  const frame = useRef<HTMLDivElement>(null);
  const panel = usePanel();
  useFocusOnOpen(frame);
  const heading = (
    <Heading level={1} variant="display">
      {title}
    </Heading>
  );
  return (
    <div ref={frame} className="mx-auto grid w-full max-w-lg content-start gap-4">
      {/* A little wider than the cards, so their shadows don't show beside it when they scroll behind it. */}
      <header className="sticky top-0 z-10 -mx-1 flex min-h-20 items-center gap-2 bg-background px-1">
        {onBack && (
          <Button variant="icon" aria-label={messages.nav.back} onClick={onBack}>
            <ArrowLeft aria-hidden="true" className="size-6" />
          </Button>
        )}
        <div className="flex-1">{panel ? panel.title(heading) : heading}</div>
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
