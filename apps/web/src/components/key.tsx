/** The key that does the same as the button it stands on or beside (HOME-20), such as Enter. */
export function Key({ children }: { children: string }) {
  return (
    <span aria-hidden="true" className="inline-flex">
      <kbd className="grid min-w-6 place-items-center rounded-sm border border-line-strong bg-surface px-1.5 font-code text-xs font-normal text-muted">
        {children}
      </kbd>
    </span>
  );
}
