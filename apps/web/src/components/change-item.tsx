import type { ReactNode } from "react";
import { Badge } from "@/components/badge";
import { Disclosure } from "@/components/ui/disclosure";
import { Switch } from "@/components/ui/switch";
import { messages } from "@/messages/en";

type ChangeItemProps = {
  /** A concept's term, a word, or a quote's first words. */
  headline: string;
  /** The headline's language, when it is a word. */
  lang?: string | undefined;
  /** "Big change" next to the headline (UPD-9). */
  badge?: string | undefined;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** What opens in place: the item's content, or its changes. */
  children: ReactNode;
  /** **Start over** on the item's row (UPD-10), when it offers it. */
  startOver?:
    | {
        checked: boolean;
        onCheckedChange: (checked: boolean) => void;
        disabled?: boolean;
      }
    | undefined;
};

/**
 * An item in the changes view (UPD-22), in a `List`-like column of
 * `group/item`s: its headline, which opens its content or changes in place
 * like a search result, and on a changed item, a **Start over** switch below
 * the headline, outside the button. Screen readers hear the switch with the
 * item's headline.
 */
export function ChangeItem({
  headline,
  lang,
  badge,
  open,
  onOpenChange,
  children,
  startOver,
}: ChangeItemProps) {
  const m = messages.changes;
  return (
    <li className="group/item">
      <Disclosure
        open={open}
        onOpenChange={onOpenChange}
        summary={
          <span className="flex min-w-0 items-center gap-2">
            <span lang={lang} className="truncate font-content font-semibold text-foreground">
              {headline}
            </span>
            {badge && <Badge>{badge}</Badge>}
          </span>
        }
      >
        {children}
      </Disclosure>
      {startOver && (
        <div className="flex items-center justify-between gap-3 pb-2">
          <span aria-hidden="true" className="text-sm text-foreground">
            {m.startOver}
          </span>
          <Switch
            aria-label={m.startOverFor(headline)}
            checked={startOver.checked}
            onCheckedChange={startOver.onCheckedChange}
            disabled={startOver.disabled}
          />
        </div>
      )}
    </li>
  );
}
