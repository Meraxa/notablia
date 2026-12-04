import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

type CardProps = {
  children: ReactNode;
  /** Centers the content, for a short screen such as sign-in. */
  centered?: boolean;
  className?: string;
};

/** A panel on the surface color that groups the content of a screen or a section. */
export function Card({ children, centered = false, className }: CardProps) {
  return (
    <section
      className={cn(
        "grid gap-4 rounded-lg border border-line bg-surface px-6 py-8 shadow-sm",
        centered && "justify-items-center text-center",
        className,
      )}
    >
      {children}
    </section>
  );
}
