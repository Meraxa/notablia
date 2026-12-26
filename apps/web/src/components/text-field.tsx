import { type ComponentProps, useId } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

type TextFieldProps = Omit<ComponentProps<"input">, "id" | "aria-describedby" | "aria-invalid"> & {
  label: string;
  /** A line between the label and the field that says what to enter. */
  hint?: string;
  /** What is wrong with the value, below the field; screen readers announce it. */
  error?: string | null;
  /** The ID of text elsewhere that screen readers read with the field, such as the word it asks for. */
  describedBy?: string;
};

/** A labelled single-line field with an optional hint and error, such as the feed address. */
export function TextField({ label, hint, error, describedBy, ...input }: TextFieldProps) {
  const id = useId();
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;
  const descriptions = [describedBy, hint && hintId, error && errorId].filter(Boolean).join(" ");
  return (
    <div className="grid gap-1">
      <Label htmlFor={id}>{label}</Label>
      {hint && (
        <p id={hintId} className="text-sm text-muted">
          {hint}
        </p>
      )}
      <Input
        id={id}
        aria-describedby={descriptions || undefined}
        aria-invalid={error ? true : undefined}
        {...input}
      />
      {error && (
        <p id={errorId} role="alert" className="text-sm text-danger wrap-anywhere">
          {error}
        </p>
      )}
    </div>
  );
}
