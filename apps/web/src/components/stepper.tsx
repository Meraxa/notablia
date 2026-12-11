import { Minus, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";

type StepperProps = {
  label: string;
  /** What the value means, below the label. */
  hint: string;
  value: number;
  min: number;
  max: number;
  /** The names of − and +, such as "Fewer cards per session". */
  lessLabel: string;
  moreLabel: string;
  onChange: (value: number) => void;
};

/**
 * A number to set with − and +, such as a setting (SET-1): its label, the
 * value between the buttons, and a hint. − and + stop at the range's ends.
 * Screen readers announce the new value.
 */
export function Stepper({
  label,
  hint,
  value,
  min,
  max,
  lessLabel,
  moreLabel,
  onChange,
}: StepperProps) {
  return (
    <fieldset className="flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-line py-3 first-of-type:border-t-0 first-of-type:pt-0 last-of-type:pb-0">
      {/* Floated, the legend lines up with the buttons like any other element;
          it stays the fieldset's first child, which names the group. */}
      <legend className="float-left flex-1 font-semibold text-foreground">{label}</legend>
      <div className="flex shrink-0 items-center">
        <Button
          variant="icon"
          aria-label={lessLabel}
          disabled={value <= min}
          onClick={() => onChange(Math.max(min, value - 1))}
        >
          <Minus aria-hidden="true" className="size-5" />
        </Button>
        <output aria-live="polite" className="w-8 text-center text-lg font-semibold tabular-nums">
          {value}
        </output>
        <Button
          variant="icon"
          aria-label={moreLabel}
          disabled={value >= max}
          onClick={() => onChange(Math.min(max, value + 1))}
        >
          <Plus aria-hidden="true" className="size-5" />
        </Button>
      </div>
      <p className="w-full text-sm text-muted">{hint}</p>
    </fieldset>
  );
}
