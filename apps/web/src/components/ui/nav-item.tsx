import type { LucideIcon } from "lucide-react";
import type { ComponentProps } from "react";
import { cn } from "@/lib/cn";

type NavItemProps = Omit<ComponentProps<"button">, "children"> & {
  icon: LucideIcon;
  label: string;
  /** The destination on screen: marked with `accent` and `aria-current="page"`. */
  current: boolean;
  /**
   * Something waits there, such as an update on Sources (UPD-18): a dot on
   * the icon, and this name for screen readers, which starts with the label.
   */
  marked?: string;
};

/**
 * A destination in the tab bar or the side rail: its icon above its name.
 * Only `Navigation` uses it; actions use `Button`.
 */
export function NavItem({ icon: Icon, label, current, marked, className, ...props }: NavItemProps) {
  return (
    <button
      type="button"
      aria-current={current ? "page" : undefined}
      aria-label={marked}
      className={cn(
        // px-1: five names fit side by side at 320 pixels.
        "flex min-h-14 w-full cursor-pointer flex-col items-center justify-center gap-1 rounded-md px-1 py-1 text-xs font-semibold transition-colors duration-fast ease-standard",
        current ? "text-accent" : "text-muted hover:bg-accent-soft",
        className,
      )}
      {...props}
    >
      <span className="relative">
        <Icon aria-hidden="true" className="size-6" />
        {marked && (
          <span
            aria-hidden="true"
            className="absolute -top-0.5 -right-1 size-2.5 rounded-full border-2 border-surface bg-accent"
          />
        )}
      </span>
      {label}
    </button>
  );
}
