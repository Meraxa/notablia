import { useId } from "react";
import { Switch } from "@/components/ui/switch";

type SwitchFieldProps = {
  label: string;
  /** What the switch does, below the label. */
  hint: string;
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  /** It can't be used, such as offline. */
  disabled?: boolean;
  /** Its change is on its way: it ignores more and keeps the focus. */
  busy?: boolean;
};

/**
 * A setting that is on or off, with its label and a hint, such as a source's
 * **Update automatically** (UPD-17). The label names the switch and the hint
 * describes it, for screen readers too.
 */
export function SwitchField({
  label,
  hint,
  checked,
  onCheckedChange,
  disabled,
  busy = false,
}: SwitchFieldProps) {
  const id = useId();
  return (
    <div className="flex items-center gap-3">
      <div className="grid flex-1 gap-1">
        <p id={`${id}-label`} className="font-semibold text-foreground">
          {label}
        </p>
        <p id={`${id}-hint`} className="text-sm text-muted">
          {hint}
        </p>
      </div>
      <Switch
        aria-labelledby={`${id}-label`}
        aria-describedby={`${id}-hint`}
        checked={checked}
        onCheckedChange={(next) => {
          if (!busy) onCheckedChange(next);
        }}
        disabled={disabled}
        aria-disabled={busy || undefined}
      />
    </div>
  );
}
