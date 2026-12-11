import type { LucideIcon } from "lucide-react";
import type { ComponentProps } from "react";
import { cn } from "@/lib/cn";

type NavItemProps = Omit<ComponentProps<"button">, "children"> & {
  icon: LucideIcon;
  label: string;
  /** The destination on screen: marked with `accent` and `aria-current="page"`. */
  current: boolean;
};

/**
 * A destination in the tab bar or the side rail: its icon above its name.
 * Only `Navigation` uses it; actions use `Button`.
 */
export function NavItem({ icon: Icon, label, current, className, ...props }: NavItemProps) {
  return (
    <button
      type="button"
      aria-current={current ? "page" : undefined}
      className={cn(
        "flex min-h-14 w-full cursor-pointer flex-col items-center justify-center gap-1 rounded-md px-2 py-1 text-xs font-semibold transition-colors duration-fast ease-standard",
        current ? "text-accent" : "text-muted hover:bg-accent-soft",
        className,
      )}
      {...props}
    >
      <Icon aria-hidden="true" className="size-6" />
      {label}
    </button>
  );
}
