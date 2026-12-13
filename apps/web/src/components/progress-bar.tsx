import { cn } from "@/lib/cn";

type ProgressBarProps = {
  done: number;
  total: number;
  /** Its name for screen readers, such as "Steps done". */
  label: string;
  /** Its value for screen readers, such as "3 of 8 steps". */
  valueText: string;
};

/**
 * How far through a few steps the user is, such as a lesson's (CRS-7): one
 * segment per step, those done in `accent`. Screen readers read it as a
 * progress bar with its name and value.
 */
export function ProgressBar({ done, total, label, valueText }: ProgressBarProps) {
  const steps = Array.from({ length: total }, (_, index) => index);
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={total}
      aria-valuenow={done}
      aria-valuetext={valueText}
      className="flex h-2 gap-0.5"
    >
      {steps.map((step) => (
        <span
          key={step}
          className={cn("flex-1 rounded-full", step < done ? "bg-accent" : "bg-line-strong")}
        />
      ))}
    </div>
  );
}
