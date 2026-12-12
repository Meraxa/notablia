import { Switch as SwitchPrimitive } from "radix-ui";
import type { ComponentProps } from "react";
import { cn } from "@/lib/cn";

type SwitchProps = Omit<ComponentProps<typeof SwitchPrimitive.Root>, "children">;

/**
 * A setting that is on or off, such as **Update automatically** (UPD-17): a
 * button with `role="switch"` and `aria-checked`. The track sits in a
 * 44-pixel target (DS-13) and is filled with `accent` when on. Name it with
 * `aria-labelledby` or `aria-label`. Use `aria-disabled` instead of
 * `disabled` while it is busy with its own change, so it keeps the focus.
 */
export function Switch({ className, ...props }: SwitchProps) {
  return (
    <SwitchPrimitive.Root
      className={cn(
        "group inline-flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-full disabled:cursor-not-allowed disabled:opacity-60 aria-disabled:cursor-not-allowed aria-disabled:opacity-60",
        className,
      )}
      {...props}
    >
      <span className="flex h-6 w-11 items-center rounded-full border border-line-strong bg-surface-raised p-0.5 transition-colors duration-fast ease-standard group-aria-checked:border-accent group-aria-checked:bg-accent">
        <SwitchPrimitive.Thumb className="block size-4 rounded-full bg-line-strong transition-transform duration-fast ease-standard group-aria-checked:translate-x-5 group-aria-checked:bg-on-accent" />
      </span>
    </SwitchPrimitive.Root>
  );
}
