import { Popover } from "radix-ui";
import { createContext, type ReactNode, useContext, useRef } from "react";

/** Closes the menu, then does what was chosen in it. */
const Choose = createContext<(action: () => void) => void>(() => {});

type MenuProps = {
  /** Its name for screen readers. */
  label: string;
  trigger: ReactNode;
  children: ReactNode;
};

/** A menu that opens below its button, such as the account's (HOME-3). */
export function Menu({ label, trigger, children }: MenuProps) {
  const button = useRef<HTMLButtonElement>(null);
  const close = useRef<HTMLButtonElement>(null);
  const chosen = useRef<(() => void) | undefined>(undefined);
  return (
    <Popover.Root>
      <Popover.Trigger asChild ref={button}>
        {trigger}
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          align="end"
          sideOffset={8}
          aria-label={label}
          className="z-20 grid w-72 rounded-lg border border-line bg-surface-raised p-2 text-foreground shadow-md"
          // The button has the focus again before the chosen action runs, so
          // what the action opens gives it back to the button (HOME-6). After
          // a click elsewhere, the focus stays there.
          onCloseAutoFocus={(event) => {
            const action = chosen.current;
            if (!action) return;
            event.preventDefault();
            chosen.current = undefined;
            button.current?.focus();
            action();
          }}
        >
          <Choose.Provider
            value={(action) => {
              chosen.current = action;
              close.current?.click();
            }}
          >
            {children}
          </Choose.Provider>
          <Popover.Close ref={close} hidden />
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}

const item =
  "flex min-h-11 w-full cursor-pointer items-center gap-3 rounded-md px-3 text-left text-base text-foreground hover:bg-accent-soft";

/** An entry of a `Menu`: what it does happens once the menu has closed. */
export function MenuItem({ onSelect, children }: { onSelect: () => void; children: ReactNode }) {
  const choose = useContext(Choose);
  return (
    <button type="button" className={item} onClick={() => choose(onSelect)}>
      {children}
    </button>
  );
}

/** An entry of a `Menu` that opens a website in a new tab. */
export function MenuLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Popover.Close asChild>
      <a className={item} href={href} target="_blank" rel="noreferrer">
        {children}
      </a>
    </Popover.Close>
  );
}

/** Text at the top of a `Menu`, such as the account it is about. */
export function MenuLabel({ children }: { children: ReactNode }) {
  return <div className="grid gap-1 px-3 py-2 wrap-anywhere">{children}</div>;
}
