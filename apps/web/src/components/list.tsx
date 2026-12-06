import type { ReactNode } from "react";

/** A list of rows divided by lines, such as the start screen's sources. */
export function List({ children }: { children: ReactNode }) {
  return <ul className="grid divide-y divide-line">{children}</ul>;
}

/** A row of a `List`: a name and, at the end, a detail in muted text. */
export function ListRow({ title, detail }: { title: string; detail: string }) {
  return (
    <li className="flex items-baseline justify-between gap-4 py-3 first:pt-0 last:pb-0">
      <span className="text-foreground wrap-anywhere">{title}</span>
      <span className="shrink-0 text-muted">{detail}</span>
    </li>
  );
}
