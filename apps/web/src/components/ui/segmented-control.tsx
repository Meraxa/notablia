import { RadioGroup } from "radix-ui";
import { useId } from "react";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/cn";

type SegmentedControlProps<T extends string> = {
  /** The group's name for screen readers, such as "Policy". */
  label: string;
  /** Shows the name above the choices, like a form field's label, such as "Expires in" (MCP-2). */
  showLabel?: boolean;
  options: readonly {
    value: T;
    label: string;
    /** How many there are of it, below the label, with a `name` that says both (SRC-31). */
    count?: { text: string; name: string };
  }[];
  value: T;
  onValueChange: (value: T) => void;
  className?: string;
};

/** An option's label, with its count below it. */
const Choice = ({ label, count }: { label: string; count: string | undefined }) => (
  <>
    {label}
    {count !== undefined && <span className="block">{count}</span>}
  </>
);

/**
 * One choice out of a few, side by side, such as Search's policy filter
 * (SEARCH-4): a radio group, so the arrow keys move between the choices and
 * Tab leaves the group. The chosen one is marked with `accent-soft`. Each
 * choice is as wide as its label in bold, and the room left is shared out, so
 * a long label fits and choosing another moves nothing. On a screen too
 * narrow for all of them, such as 320 pixels, the choices wrap to a second
 * row (DS-10). `showLabel` puts its name above it, as a form field's.
 */
export function SegmentedControl<T extends string>({
  label,
  showLabel = false,
  options,
  value,
  onValueChange,
  className,
}: SegmentedControlProps<T>) {
  const id = useId();
  const group = (
    <RadioGroup.Root
      aria-label={showLabel ? undefined : label}
      aria-labelledby={showLabel ? id : undefined}
      orientation="horizontal"
      value={value}
      onValueChange={(next) => onValueChange(next as T)}
      className={cn("flex flex-wrap gap-1 rounded-md border border-line bg-surface p-1", className)}
    >
      {options.map((option) => (
        <RadioGroup.Item
          key={option.value}
          value={option.value}
          aria-label={option.count?.name}
          className="grid min-h-11 min-w-11 flex-auto cursor-pointer place-items-center rounded-sm px-1 text-sm text-muted transition-colors duration-fast ease-standard hover:bg-accent-soft aria-checked:bg-accent-soft aria-checked:font-semibold aria-checked:text-foreground"
        >
          <span className="col-start-1 row-start-1">
            <Choice label={option.label} count={option.count?.text} />
          </span>
          {/* Holds the bold label's width while the label isn't bold. */}
          <span aria-hidden="true" className="invisible col-start-1 row-start-1 font-semibold">
            <Choice label={option.label} count={option.count?.text} />
          </span>
        </RadioGroup.Item>
      ))}
    </RadioGroup.Root>
  );
  if (!showLabel) return group;
  return (
    <div className="grid gap-1">
      <Label asChild>
        <span id={id}>{label}</span>
      </Label>
      {group}
    </div>
  );
}
