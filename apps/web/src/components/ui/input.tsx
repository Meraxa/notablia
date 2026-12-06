import type { ComponentProps } from "react";
import { cn } from "@/lib/cn";

/** A single-line text field. Pair it with a `Label`. */
export function Input({ className, ...props }: ComponentProps<"input">) {
  return (
    <input
      className={cn(
        "min-h-11 w-full rounded-md border border-line-strong bg-surface-raised px-3 text-base text-foreground placeholder:text-muted aria-invalid:border-danger",
        className,
      )}
      {...props}
    />
  );
}
