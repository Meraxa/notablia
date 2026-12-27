import { RadioGroup } from "radix-ui";
import { type ReactNode, useRef } from "react";
import { cn } from "@/lib/cn";

type OptionListProps<T extends string> = {
  /** The list's name for screen readers, such as "Results". */
  label: string;
  options: readonly { value: T; content: ReactNode }[];
  value: T | null;
  /** `picked` with a click, also on the entry already chosen; false when the arrow keys reached it. */
  onValueChange: (value: T, picked: boolean) => void;
  className?: string;
};

/**
 * A list to choose one entry from, whose content shows beside it, such as
 * Search's results (SEARCH-7): a radio group, so the arrow keys move through
 * it and Tab leaves it. The chosen entry is marked with `accent-soft`.
 */
export function OptionList<T extends string>({
  label,
  options,
  value,
  onValueChange,
  className,
}: OptionListProps<T>) {
  // Radix clicks the entry an arrow key reaches, and says nothing about a click on the chosen one.
  const withKeys = useRef(false);
  return (
    <RadioGroup.Root
      aria-label={label}
      value={value ?? ""}
      onValueChange={(next) => withKeys.current && onValueChange(next as T, false)}
      onKeyDownCapture={(event) => {
        withKeys.current = event.key.startsWith("Arrow");
      }}
      onKeyUpCapture={() => {
        withKeys.current = false;
      }}
      className={cn("grid content-start gap-1", className)}
    >
      {options.map((option) => (
        <RadioGroup.Item
          key={option.value}
          value={option.value}
          onClick={() => !withKeys.current && onValueChange(option.value, true)}
          className="grid min-h-11 w-full cursor-pointer content-center rounded-md px-3 py-2 text-left text-foreground hover:bg-surface aria-checked:bg-accent-soft"
        >
          {option.content}
        </RadioGroup.Item>
      ))}
    </RadioGroup.Root>
  );
}
