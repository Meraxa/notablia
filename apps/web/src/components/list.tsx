import { ChevronRight } from "lucide-react";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";

/** A list of rows divided by lines, such as common feeds in Add something to learn. */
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
 * A `description` adds a line under the name, such as a common feed's in the
 * catalog (CF-4); `disabled` shows it but can't be selected, such as offline (CF-6).
 */
export function ListRowButton({
  title,
  description,
  detail,
  disabled = false,
  onSelect,
}: {
  title: string;
  description?: string;
  detail: string;
  disabled?: boolean;
  onSelect: () => void;
}) {
  return (
    <li className="py-1 first:pt-0 last:pb-0">
      <Button variant="row" disabled={disabled} onClick={onSelect}>
        {description ? (
          <span className="grid gap-1">
            <span className="wrap-anywhere">{title}</span>
            <span className="text-sm text-muted">{description}</span>
          </span>
        ) : (
          <span className="wrap-anywhere">{title}</span>
        )}
        <span className="ml-auto shrink-0 text-muted">{detail}</span>
        <ChevronRight aria-hidden="true" className="size-5 shrink-0 text-muted" />
      </Button>
    </li>
  );
}
