import { Check } from "lucide-react";
import { Checkbox as CheckboxPrimitive } from "radix-ui";
import type { ReactNode } from "react";
import { cn } from "@/lib/cn";
import { buttonVariants } from "./button";

type CheckboxProps = {
  id?: string | undefined;
  checked: boolean;
  /** A click or Space, with whether Shift was held, which selects a range (SRC-42). */
  onToggle: (shift: boolean) => void;
  /** Its change is on its way: it keeps the focus and does nothing. */
  busy?: boolean;
  /** What is chosen with it, which names it. */
  children: ReactNode;
};

/**
 * A checkbox as wide as the row it stands in: the box and what it chooses are
 * one target, looking like a `row` button. Space changes it; Enter does not.
 */
export function Checkbox({ id, checked, onToggle, busy = false, children }: CheckboxProps) {
  return (
    <CheckboxPrimitive.Root
      id={id}
      checked={checked}
      aria-disabled={busy || undefined}
      onClick={(event) => {
        if (!busy) onToggle(event.shiftKey);
      }}
      // A click with Shift would otherwise mark the text between the two rows.
      className={cn(buttonVariants({ variant: "row" }), "group select-none gap-3")}
    >
      <span
        aria-hidden="true"
        className="grid size-5 shrink-0 place-items-center rounded-sm border border-line-strong bg-surface-raised text-on-accent group-aria-checked:border-accent group-aria-checked:bg-accent"
      >
        {checked && <Check className="size-4" />}
      </span>
      {children}
    </CheckboxPrimitive.Root>
  );
}
