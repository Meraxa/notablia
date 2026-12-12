import { ChevronRight } from "lucide-react";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";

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

/**
 * A row of a `List` that opens something, such as a source on the Sources
 * screen: its name, a detail in muted text and a chevron, all one button.
 */
export function ListRowButton({
  title,
  detail,
  onSelect,
}: {
  title: string;
  detail: string;
  onSelect: () => void;
}) {
  return (
    <li className="py-1 first:pt-0 last:pb-0">
      <Button variant="row" onClick={onSelect}>
        <span className="wrap-anywhere">{title}</span>
        <span className="ml-auto shrink-0 text-muted">{detail}</span>
        <ChevronRight aria-hidden="true" className="size-5 shrink-0 text-muted" />
      </Button>
    </li>
  );
}
