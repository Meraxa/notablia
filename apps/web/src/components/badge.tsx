import type { ReactNode } from "react";

/** A short label next to a name, such as "Big change" on a changed item (UPD-22). */
export function Badge({ children }: { children: ReactNode }) {
  return (
    <span className="inline-block shrink-0 rounded-full bg-accent-soft px-2 py-0.5 font-ui text-xs font-semibold text-foreground">
      {children}
    </span>
  );
}
