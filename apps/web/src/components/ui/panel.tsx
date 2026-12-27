import { Dialog } from "radix-ui";
import { createContext, type ReactNode, useContext, useLayoutEffect, useRef } from "react";

/** What a `Screen` needs from the panel around it. */
type PanelFrame = {
  onClose: () => void;
  /** Makes the heading the panel's name for screen readers. */
  title: (heading: ReactNode) => ReactNode;
};

const Frame = createContext<PanelFrame | null>(null);

/** The panel around a screen, or null outside of one. */
export const usePanel = () => useContext(Frame);

type PanelProps = {
  open: boolean;
  /** Close, the Escape key or a click beside the panel (HOME-4). */
  onClose: () => void;
  /**
   * What takes the focus after closing (HOME-6): what opened the panel, or something else when
   * that is gone (null), from the ID of the section it was in.
   */
  returnFocus: (opener: HTMLElement | null, section: string | undefined) => HTMLElement | null;
  /** A `Screen`, whose heading names the panel. */
  children: ReactNode;
};

/**
 * What opens over the home page (HOME-4 to HOME-6): at the right side, as high
 * as the window. The focus stays inside, and returns to what opened it.
 */
export function Panel({ open, onClose, returnFocus, children }: PanelProps) {
  const opener = useRef<HTMLElement | null>(null);
  const section = useRef<string | undefined>(undefined);
  // Before the screen in the panel takes the focus.
  useLayoutEffect(() => {
    if (!open) return;
    opener.current = document.activeElement as HTMLElement | null;
    section.current = opener.current?.closest("section[id]")?.id;
  }, [open]);
  return (
    <Dialog.Root open={open} onOpenChange={(next) => !next && onClose()}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-20 bg-overlay" />
        <Dialog.Content
          aria-describedby={undefined}
          className="fixed inset-y-0 right-0 z-20 w-full max-w-lg overflow-y-auto scroll-pt-20 bg-background px-6 pb-8 text-foreground shadow-md"
          // The screen in it takes the focus with its heading.
          onOpenAutoFocus={(event) => event.preventDefault()}
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            const back = opener.current;
            returnFocus(
              back?.isConnected && back !== document.body ? back : null,
              section.current,
            )?.focus();
          }}
        >
          <Frame.Provider
            value={{
              onClose,
              title: (heading) => <Dialog.Title asChild>{heading}</Dialog.Title>,
            }}
          >
            {children}
          </Frame.Provider>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
