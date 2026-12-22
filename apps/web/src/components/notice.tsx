import type { ReactNode } from "react";

/**
 * A short note about something that just happened or the current state, such
 * as a cancelled sign-in or being offline. Screen readers announce it.
 */
export function Notice({ children }: { children: ReactNode }) {
  return (
    <p
      role="status"
      className="w-full rounded-sm bg-accent-soft px-3 py-2 text-sm text-foreground wrap-anywhere"
    >
      {children}
    </p>
  );
}
