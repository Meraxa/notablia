import type { ReactNode } from "react";

/**
 * A short note about something that just happened or the current state, such
 * as a cancelled sign-in or being offline. Screen readers announce it. With an
 * `id`, it can describe the control that takes the focus: a notice that comes
 * with a new card isn't announced by itself everywhere.
 */
export function Notice({ children, id }: { children: ReactNode; id?: string | undefined }) {
  return (
    <p
      id={id}
      role="status"
      className="w-full rounded-sm bg-accent-soft px-3 py-2 text-sm text-foreground wrap-anywhere"
    >
      {children}
    </p>
  );
}
