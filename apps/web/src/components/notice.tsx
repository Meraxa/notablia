import type { ReactNode, Ref } from "react";

/**
 * A short note about something that just happened or the current state, such
 * as a cancelled sign-in or being offline. Screen readers announce it. With an
 * `id`, it can describe the control that takes the focus: a notice that comes
 * with a new card isn't announced by itself everywhere.
 *
 * With an `action`, such as **Undo**, the button stands beside the text. It is
 * `quiet`: the border of the others is too faint on this background (DS-11).
 * Null keeps the empty notice on the page for screen readers only, which
 * announce the text that comes into it later. `ref` is for scrolling to it.
 */
export function Notice({
  children,
  id,
  action,
  ref,
}: {
  children: ReactNode;
  id?: string | undefined;
  action?: ReactNode;
  ref?: Ref<HTMLDivElement>;
}) {
  if (action !== undefined) {
    return (
      <div
        ref={ref}
        className={
          action
            ? "flex w-full items-center justify-between gap-2 rounded-sm bg-accent-soft px-3 py-2"
            : "sr-only"
        }
      >
        <p id={id} role="status" className="text-sm text-foreground wrap-anywhere">
          {children}
        </p>
        {action}
      </div>
    );
  }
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
