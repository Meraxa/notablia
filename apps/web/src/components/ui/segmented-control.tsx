import { RadioGroup } from "radix-ui";
import { cn } from "@/lib/cn";

type SegmentedControlProps<T extends string> = {
  /** The group's name for screen readers, such as "Policy". */
  label: string;
  options: readonly { value: T; label: string }[];
  value: T;
  onValueChange: (value: T) => void;
  className?: string;
};

/**
 * One choice out of a few, side by side, such as Search's policy filter
 * (SEARCH-4): a radio group, so the arrow keys move between the choices and
 * Tab leaves the group. The chosen one is marked with `accent-soft`.
 */
export function SegmentedControl<T extends string>({
  label,
  options,
  value,
  onValueChange,
  className,
}: SegmentedControlProps<T>) {
  return (
    <RadioGroup.Root
      aria-label={label}
      orientation="horizontal"
      value={value}
      onValueChange={(next) => onValueChange(next as T)}
      className={cn(
        "grid auto-cols-fr grid-flow-col gap-1 rounded-md border border-line bg-surface p-1",
        className,
      )}
    >
      {options.map((option) => (
        <RadioGroup.Item
          key={option.value}
          value={option.value}
          className="min-h-11 cursor-pointer rounded-sm px-1 text-sm text-muted transition-colors duration-fast ease-standard hover:bg-accent-soft aria-checked:bg-accent-soft aria-checked:font-semibold aria-checked:text-foreground"
        >
          {option.label}
        </RadioGroup.Item>
      ))}
    </RadioGroup.Root>
  );
}
