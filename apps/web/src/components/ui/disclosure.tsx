import { ChevronDown } from "lucide-react";
import { Collapsible } from "radix-ui";
import type { ReactNode } from "react";

type DisclosureProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** What the button shows, open or closed. */
  summary: ReactNode;
  /** What opens below it. */
  children: ReactNode;
};

/**
 * A button that opens content in place below it and closes it again, such as
 * a search result (SEARCH-11). The button says whether it is open
 * (`aria-expanded`), and a chevron turns with it. In a list whose items are
 * `group/item`, the last one adds no space below its content, so the list's
 * container sets the space at the end.
 */
export function Disclosure({ open, onOpenChange, summary, children }: DisclosureProps) {
  return (
    <Collapsible.Root open={open} onOpenChange={onOpenChange}>
      <Collapsible.Trigger className="group -mx-2 flex min-h-14 w-full cursor-pointer items-center justify-between gap-3 rounded-md px-2 py-2 text-left transition-colors duration-fast ease-standard hover:bg-accent-soft">
        <span className="grid min-w-0 gap-1">{summary}</span>
        <ChevronDown
          aria-hidden="true"
          className="size-5 shrink-0 text-muted transition-transform duration-fast ease-standard group-aria-expanded:rotate-180"
        />
      </Collapsible.Trigger>
      <Collapsible.Content className="grid gap-3 pt-1 pb-4 group-last/item:pb-1">
        {children}
      </Collapsible.Content>
    </Collapsible.Root>
  );
}
