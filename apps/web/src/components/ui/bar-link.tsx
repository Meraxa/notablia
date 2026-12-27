import type { ComponentProps } from "react";
import { cn } from "@/lib/cn";

type BarLinkProps = Omit<ComponentProps<"a">, "href"> & {
  /** The section it leads to, such as "#library". */
  href: `#${string}`;
  /** Its section is in view: marked with `accent-soft` and `aria-current`. */
  current: boolean;
};

/** A link in the bar at the top that leads to a section of the home page (HOME-2). Only `TopBar` uses it. */
export function BarLink({ current, className, ...props }: BarLinkProps) {
  return (
    <a
      aria-current={current ? "true" : undefined}
      className={cn(
        "flex min-h-11 items-center rounded-md px-3 font-semibold no-underline transition-colors duration-fast ease-standard",
        current
          ? "bg-accent-soft text-foreground"
          : "text-muted hover:bg-accent-soft hover:text-foreground",
        className,
      )}
      {...props}
    />
  );
}
